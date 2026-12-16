import { describe, expect, it } from 'vitest'
import { FOOT_LOCK, createFootLock, updateFootLock, type FootFrame } from './footLock'

const dt = 1 / 60
/** an animated foot on the ground at x, sliding along z by `slide` metres per frame */
const frame = (z: number, over: Partial<FootFrame> = {}): FootFrame => ({
  ankle: { x: 0, y: 0.1, z }, heel: { x: 0, y: 0.005, z: z - 0.05 }, ball: { x: 0, y: 0.012, z: z + 0.11 },
  ground: 0, bodySpeed: 1, otherStepping: false, teleported: false, dt, ...over,
})

describe('foot lock', () => {
  it('pins a planted foot that the animation slides (a stop blending into idle)', () => {
    const s = createFootLock()
    let out = updateFootLock(s, frame(0))
    for (let i = 1; i <= 30; i++) out = updateFootLock(s, frame(i * 0.004)) // 12 cm slide in 0.5 s
    expect(out.weight).toBeCloseTo(1, 2)
    expect(Math.abs(out.z)).toBeLessThan(0.005)
  })

  it('follows the animation when the foot lifts, with no jump', () => {
    const s = createFootLock()
    for (let i = 0; i <= 20; i++) updateFootLock(s, frame(i * 0.003))
    const lift = (h: number, z: number) => frame(z, { heel: { x: 0, y: h, z: z - 0.05 }, ball: { x: 0, y: h + 0.01, z: z + 0.11 }, ankle: { x: 0, y: 0.1 + h, z } })
    let prev = updateFootLock(s, lift(0.05, 0.063))
    for (let i = 1; i < 20; i++) {
      const out = updateFootLock(s, lift(0.05 + i * 0.005, 0.063 + i * 0.03))
      expect(Math.hypot(out.x - prev.x, out.z - prev.z)).toBeLessThan(0.08)
      prev = out
    }
    expect(prev.weight).toBe(0)
  })

  it('hands the anchor from the heel to the ball without moving the foot (heel-to-toe roll)', () => {
    const s = createFootLock()
    updateFootLock(s, frame(0))
    // heel rises, ball becomes the lowest point; the ankle moves forward a bit with the roll
    const roll = frame(0.02, { heel: { x: 0, y: 0.03, z: -0.03 }, ball: { x: 0, y: 0.004, z: 0.11 }, ankle: { x: 0, y: 0.12, z: 0.02 } })
    const out = updateFootLock(s, roll)
    expect(out.z).toBeCloseTo(0.02, 3) // the ball did not move, so nothing to correct
  })

  it('takes a small settle step when idle with the foot far from its idle place', () => {
    const s = createFootLock()
    updateFootLock(s, frame(0, { bodySpeed: 0 }))
    let stepped = false
    let maxLift = 0
    for (let i = 0; i < 120; i++) {
      const out = updateFootLock(s, frame(0.1, { bodySpeed: 0 })) // idle pose wants the foot 10 cm ahead
      if (out.stepping) stepped = true
      maxLift = Math.max(maxLift, out.y - 0.1)
    }
    const end = updateFootLock(s, frame(0.1, { bodySpeed: 0 }))
    expect(stepped).toBe(true)
    expect(maxLift).toBeGreaterThan(0.02)
    expect(end.z).toBeCloseTo(0.1, 2)
  })

  it('waits for the other foot before stepping', () => {
    const s = createFootLock()
    updateFootLock(s, frame(0, { bodySpeed: 0 }))
    for (let i = 0; i < 60; i++) {
      const out = updateFootLock(s, frame(0.1, { bodySpeed: 0, otherStepping: true }))
      expect(out.stepping).toBe(false)
    }
  })

  it('lets go at once on a teleport', () => {
    const s = createFootLock()
    for (let i = 0; i < 10; i++) updateFootLock(s, frame(0))
    const out = updateFootLock(s, frame(20, { teleported: true }))
    expect(out.weight).toBe(0)
    expect(out.z).toBe(20)
  })

  it('never stretches further than the release distance', () => {
    const s = createFootLock()
    let worst = 0
    for (let i = 0; i < 120; i++) {
      const out = updateFootLock(s, frame(i * 0.02))
      worst = Math.max(worst, Math.abs(out.z - i * 0.02))
    }
    expect(worst).toBeLessThanOrEqual(FOOT_LOCK.maxSlip + 1e-6)
  })
})
