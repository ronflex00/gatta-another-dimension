import { Object3D, Quaternion, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { PELVIS_DROP_MAX, pelvisDrop, solveLeg } from './legIk'

/** hip → knee → ankle chain, bent forward at the knee, like a leg in mid stance */
function leg() {
  const root = new Object3D()
  const hip = new Object3D()
  hip.position.set(0.1, 0.9, 0)
  const knee = new Object3D()
  knee.position.set(0, -0.44, 0)
  const ankle = new Object3D()
  ankle.position.set(0, -0.38, 0)
  hip.quaternion.setFromAxisAngle(new Vector3(1, 0, 0), -0.3) // thigh forward
  knee.quaternion.setFromAxisAngle(new Vector3(1, 0, 0), 0.5) // shin back
  root.add(hip)
  hip.add(knee)
  knee.add(ankle)
  root.rotation.y = 0.7
  root.updateMatrixWorld(true)
  return { root, hip, knee, ankle }
}
const wp = (o: Object3D) => o.getWorldPosition(new Vector3())

describe('solveLeg (two-bone IK)', () => {
  it('puts the ankle on a reachable target and keeps the bone lengths', () => {
    const { hip, knee, ankle } = leg()
    const target = wp(ankle).add(new Vector3(0.08, 0.03, -0.06))
    solveLeg(hip, knee, ankle, target)
    expect(wp(ankle).distanceTo(target)).toBeLessThan(1e-4)
    expect(wp(knee).distanceTo(wp(hip))).toBeCloseTo(0.44, 5)
    expect(wp(ankle).distanceTo(wp(knee))).toBeCloseTo(0.38, 5)
  })

  it('keeps the knee bending the same way (forward), and the foot orientation in the world', () => {
    const { root, hip, knee, ankle } = leg()
    const footQ = ankle.getWorldQuaternion(new Quaternion())
    const fwd = new Vector3(0, 0, 1).applyQuaternion(root.quaternion)
    const before = wp(knee).sub(wp(hip).lerp(wp(ankle), 0.5)).dot(fwd)
    solveLeg(hip, knee, ankle, wp(ankle).add(new Vector3(0, 0.1, 0)))
    const after = wp(knee).sub(wp(hip).lerp(wp(ankle), 0.5)).dot(fwd)
    expect(Math.sign(after)).toBe(Math.sign(before))
    expect(ankle.getWorldQuaternion(new Quaternion()).angleTo(footQ)).toBeLessThan(1e-4)
  })

  it('stretches straight toward an unreachable target without breaking', () => {
    const { hip, knee, ankle } = leg()
    const target = wp(hip).add(new Vector3(0, -2, 0))
    solveLeg(hip, knee, ankle, target)
    const reach = wp(ankle).distanceTo(wp(hip))
    expect(reach).toBeGreaterThan(0.81)
    expect(reach).toBeLessThanOrEqual(0.82 + 1e-6)
    expect(Number.isFinite(wp(ankle).x)).toBe(true)
  })
})

describe('pelvisDrop', () => {
  const up = new Vector3(0, 1, 0)
  it('is zero when both ankle targets are within reach', () => {
    expect(pelvisDrop([[new Vector3(0.1, 0.9, 0), new Vector3(0.1, 0.15, 0.2)]], 0.82, up)).toBe(0)
  })

  it('lowers the hips just enough for a planted foot left far behind (a start from idle under a forward lean)', () => {
    const hip = new Vector3(0.1, 0.9, 0)
    const target = new Vector3(0.1, 0.12, -0.35) // 0.85 m from the hip: out of a 0.82 m leg's reach
    const d = pelvisDrop([[hip, target]], 0.82, up)
    expect(d).toBeGreaterThan(0)
    expect(hip.clone().addScaledVector(up, -d).distanceTo(target)).toBeCloseTo(0.82 * 0.98, 3)
  })

  it('takes the leg that needs the most, and never more than the cap', () => {
    const hips: [Vector3, Vector3][] = [
      [new Vector3(0.1, 0.9, 0), new Vector3(0.1, 0.1, -0.3)],
      [new Vector3(-0.1, 0.9, 0), new Vector3(-0.1, 0.1, 0.6)],
    ]
    expect(pelvisDrop(hips, 0.82, up)).toBeCloseTo(PELVIS_DROP_MAX, 6)
  })
})
