import { describe, expect, it } from 'vitest'
import {
  PITCH_MAX, PITCH_MIN, ZOOM_MAX, ZOOM_MIN,
  applyLook, applyZoom, followFactor, orbitOffset, resolveCameraDistance,
} from './orbit'

const base = { yaw: 0, pitch: 0.3, distance: 5 }

describe('applyLook', () => {
  it('scales with the sensitivity setting and can invert the vertical axis', () => {
    const base = { yaw: 0, pitch: 0.4, distance: 5 }
    const normal = applyLook(base, 40, 20)
    const fast = applyLook(base, 40, 20, { sensitivity: 2 })
    expect(fast.yaw).toBeCloseTo(normal.yaw * 2)
    expect(fast.pitch - base.pitch).toBeCloseTo((normal.pitch - base.pitch) * 2)
    const inverted = applyLook(base, 40, 20, { invertY: true })
    expect(inverted.yaw).toBeCloseTo(normal.yaw)
    expect(inverted.pitch - base.pitch).toBeCloseTo(-(normal.pitch - base.pitch))
  })

  it('turns left when the mouse moves right (yaw decreases)', () => {
    expect(applyLook(base, 100, 0).yaw).toBeLessThan(0)
  })

  it('never lets the pitch flip over the top or under the ground', () => {
    expect(applyLook(base, 0, 1e6).pitch).toBe(PITCH_MAX)
    expect(applyLook(base, 0, -1e6).pitch).toBe(PITCH_MIN)
  })
})

describe('applyZoom', () => {
  it('stays within the zoom bounds', () => {
    expect(applyZoom(base, 1e6).distance).toBe(ZOOM_MAX)
    expect(applyZoom(base, -1e6).distance).toBe(ZOOM_MIN)
  })
})

describe('orbitOffset', () => {
  it('sits behind the target on +Z at yaw 0, pitch 0', () => {
    const [x, y, z] = orbitOffset(0, 0, 5)
    expect(x).toBeCloseTo(0)
    expect(y).toBeCloseTo(0)
    expect(z).toBeCloseTo(5)
  })

  it('keeps the requested distance at any angle', () => {
    const [x, y, z] = orbitOffset(1.1, 0.6, 4)
    expect(Math.hypot(x, y, z)).toBeCloseTo(4)
  })
})

describe('resolveCameraDistance (wall collision)', () => {
  it('snaps in front of a wall immediately', () => {
    expect(resolveCameraDistance(5, 2, 5, 1 / 60)).toBeLessThan(2)
  })

  it('eases back out once the wall is gone', () => {
    const next = resolveCameraDistance(5, null, 2, 1 / 60)
    expect(next).toBeGreaterThan(2)
    expect(next).toBeLessThan(5)
  })

  it('never goes inside the character', () => {
    expect(resolveCameraDistance(5, 0.05, 5, 1 / 60)).toBeGreaterThanOrEqual(0.6)
  })
})

describe('followFactor (teleport hard-cut)', () => {
  it('smooths normal movement', () => {
    const f = followFactor(0.1, 1 / 60)
    expect(f).toBeGreaterThan(0)
    expect(f).toBeLessThan(1)
  })

  it('cuts straight to the target after a teleport or respawn', () => {
    expect(followFactor(12, 1 / 60)).toBe(1)
  })
})
