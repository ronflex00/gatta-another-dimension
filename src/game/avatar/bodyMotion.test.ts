import { describe, expect, it } from 'vitest'
import { LEAN, LOOK, leanTarget, lookAngles, pickLookTarget } from './bodyMotion'

describe('leanTarget (whole-body tilt about the feet)', () => {
  it('stays upright at constant velocity in a straight line', () => {
    const l = leanTarget(0, 0, 3)
    expect(l.pitch).toBeCloseTo(0)
    expect(l.roll).toBeCloseTo(0)
  })

  it('leans forward when accelerating and back when braking', () => {
    expect(leanTarget(4, 0, 2).pitch).toBeGreaterThan(0)
    expect(leanTarget(-4, 0, 2).pitch).toBeLessThan(0)
  })

  it('banks into a left turn (centripetal acceleration towards +X): up vector tilts to +X, roll < 0', () => {
    expect(leanTarget(0, 2, 4).roll).toBeLessThan(0)
    expect(leanTarget(0, -2, 4).roll).toBeGreaterThan(0)
  })

  it('banks more at running speed than walking, and never past the limits', () => {
    const walk = Math.abs(leanTarget(0, 3, 2).roll)
    const run = Math.abs(leanTarget(0, 3 * 2.3, 4.6).roll)
    expect(run).toBeGreaterThan(walk)
    const extreme = leanTarget(100, 100, 10)
    expect(Math.abs(extreme.pitch)).toBeLessThanOrEqual(LEAN.maxPitch)
    expect(Math.abs(extreme.roll)).toBeLessThanOrEqual(LEAN.maxRoll)
  })
})

describe('lookAngles (head turn toward a point, avatar space +Z forward)', () => {
  it('looks straight ahead at a point in front at eye height', () => {
    const a = lookAngles({ x: 0, y: LOOK.eyeHeight, z: 3 })
    expect(a.yaw).toBeCloseTo(0)
    expect(a.pitch).toBeCloseTo(0)
    expect(a.weight).toBeCloseTo(1)
  })

  it('turns left (+yaw) for a point on the left (+X) and up for a point above', () => {
    expect(lookAngles({ x: 2, y: LOOK.eyeHeight, z: 2 }).yaw).toBeGreaterThan(0)
    expect(lookAngles({ x: 0, y: 3, z: 2 }).pitch).toBeGreaterThan(0)
  })

  it('clamps the turn and lets go of targets behind the shoulder', () => {
    const side = lookAngles({ x: 3, y: LOOK.eyeHeight, z: 0.2 })
    expect(side.yaw).toBeLessThanOrEqual(LOOK.maxYaw)
    const behind = lookAngles({ x: 0.2, y: LOOK.eyeHeight, z: -3 })
    expect(behind.weight).toBe(0)
  })
})

describe('pickLookTarget', () => {
  const base = { moving: false, idleTime: 0, poi: null, camera: { x: 0, y: 1.8, z: 5 }, ahead: { x: 0, y: 1.6, z: 3 } }

  it('looks where it goes while moving', () => {
    expect(pickLookTarget({ ...base, moving: true, poi: { x: 2, y: 1.5, z: 2 } })).toEqual(base.ahead)
  })

  it('looks at a nearby point of interest when standing', () => {
    const poi = { x: 2, y: 1.5, z: 2 }
    expect(pickLookTarget({ ...base, poi })).toEqual(poi)
  })

  it('glances at the camera after a while idle with nothing around', () => {
    expect(pickLookTarget({ ...base, idleTime: 0.5 })).toBeNull()
    expect(pickLookTarget({ ...base, idleTime: LOOK.cameraAfter + 0.1 })).toEqual(base.camera)
  })
})
