import { Euler, Group, Object3D, Quaternion, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { leanUndo, unleanFoot } from './leanFeet'
import { solveLeg } from './legIk'

/** avatar root (leans about its origin, on the floor) → hips → hip → knee → ankle, a sole point under the ankle */
function rig() {
  const parent = new Group()
  parent.rotation.y = 0.7 // the avatar faces some direction in the world
  parent.position.set(3, 0, -2)
  const root = new Group()
  parent.add(root)
  const hips = new Object3D(); hips.position.set(0, 0.92, 0); root.add(hips)
  const hip = new Object3D(); hip.position.set(0.1, -0.05, 0); hips.add(hip)
  const knee = new Object3D(); knee.position.set(0, -0.41, 0.07); hip.add(knee) // knees a little bent, as in the clips
  const ankle = new Object3D(); ankle.position.set(0, -0.385, -0.07); knee.add(ankle)
  parent.updateMatrixWorld(true)
  const sole = [new Vector3(0, -0.075, -0.05), new Vector3(0, -0.075, 0.19)] // heel and pivot, foot space
  return { parent, root, hip, knee, ankle, sole }
}

const worldY = (o: Object3D, p: Vector3) => o.localToWorld(p.clone()).y

describe('feet under a leaning body', () => {
  it('a body lean tilts the planted foot into the ground (the defect)', () => {
    const r = rig()
    r.root.rotation.set(0.1, 0, -0.16) // max forward lean and max bank of bodyMotion.LEAN, toward this foot
    r.parent.updateMatrixWorld(true)
    const low = Math.min(...r.sole.map((p) => worldY(r.ankle, p)))
    expect(low).toBeLessThan(-0.01)
  })

  it('keeps the sole flat on the floor: lean removed from the foot, the leg IK reconnects it to the leaning hips', () => {
    const r = rig()
    const flat = r.sole.map((p) => r.ankle.localToWorld(p.clone()))
    const flatQ = r.ankle.getWorldQuaternion(new Quaternion())
    r.root.rotation.set(0.1, 0, -0.16)
    r.parent.updateMatrixWorld(true)
    const undo = leanUndo(r.parent.getWorldQuaternion(new Quaternion()), new Quaternion().setFromEuler(r.root.rotation), new Quaternion())
    const origin = r.root.getWorldPosition(new Vector3())
    const target = unleanFoot(r.ankle, origin, undo)
    solveLeg(r.hip, r.knee, r.ankle, target)
    r.sole.forEach((p, i) => {
      const w = r.ankle.localToWorld(p.clone())
      expect(w.distanceTo(flat[i]!)).toBeLessThan(0.002) // back where the unleaned animation put it
    })
    expect(r.ankle.getWorldQuaternion(new Quaternion()).angleTo(flatQ)).toBeLessThan(1e-3)
  })

  it('is the identity without a lean', () => {
    const undo = leanUndo(new Quaternion().setFromEuler(new Euler(0, 1.2, 0)), new Quaternion(), new Quaternion())
    expect(undo.angleTo(new Quaternion())).toBeLessThan(1e-9)
  })
})
