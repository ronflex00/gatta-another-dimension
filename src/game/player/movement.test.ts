import { describe, expect, it } from 'vitest'
import { RUN_SPEED, WALK_SPEED, approachVelocity, dampAngle, desiredVelocity, facingYaw } from './movement'

const still = { forward: 0, right: 0, run: false }

describe('desiredVelocity', () => {
  it('moves away from the camera (toward -Z) when going forward at yaw 0', () => {
    const v = desiredVelocity({ ...still, forward: 1 }, 0)
    expect(v.x).toBeCloseTo(0)
    expect(v.z).toBeCloseTo(-WALK_SPEED)
  })

  it('follows the camera yaw', () => {
    const v = desiredVelocity({ ...still, forward: 1 }, Math.PI / 2)
    expect(v.x).toBeCloseTo(-WALK_SPEED)
    expect(v.z).toBeCloseTo(0)
  })

  it('strafes to screen-right (+X at yaw 0)', () => {
    const v = desiredVelocity({ ...still, right: 1 }, 0)
    expect(v.x).toBeCloseTo(WALK_SPEED)
    expect(v.z).toBeCloseTo(0)
  })

  it('is not faster on diagonals', () => {
    const v = desiredVelocity({ forward: 1, right: 1, run: false }, 0.7)
    expect(Math.hypot(v.x, v.z)).toBeCloseTo(WALK_SPEED)
  })

  it('uses the run speed while running', () => {
    const v = desiredVelocity({ forward: 1, right: 0, run: true }, 0)
    expect(Math.hypot(v.x, v.z)).toBeCloseTo(RUN_SPEED)
  })

  it('is zero without input', () => {
    expect(desiredVelocity(still, 1.2)).toEqual({ x: 0, z: 0 })
  })
})

describe('approachVelocity', () => {
  it('converges the same way at 30 and 144 fps', () => {
    const run = (dt: number) => {
      let v = { x: 0, z: 0 }
      for (let t = 0; t < 0.5 - 1e-9; t += dt) v = approachVelocity(v, { x: 5, z: 0 }, dt)
      return v.x
    }
    const at30 = run(1 / 30)
    const at144 = run(1 / 144)
    expect(at30).toBeGreaterThan(4)
    expect(Math.abs(at30 - at144)).toBeLessThan(0.05)
  })
})

describe('facing', () => {
  it('faces +Z at yaw 0 and +X at yaw π/2', () => {
    expect(facingYaw({ x: 0, z: 1 })).toBeCloseTo(0)
    expect(facingYaw({ x: 1, z: 0 })).toBeCloseTo(Math.PI / 2)
  })

  it('turns the short way across the ±π seam', () => {
    const next = dampAngle(3.0, -3.0, 10, 1 / 60)
    expect(next).toBeGreaterThan(3.0)
  })
})
