import { describe, expect, it } from 'vitest'
import { FOOT_LOCK, createFootLock, stepOut, updateFootLock, type FootFrame } from './footLock'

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

  it('holds a flat foot whose heel and pivot touch together, even when they trade the lowest place every frame', () => {
    // the real sneaker sole: heel 6 cm behind the ankle, push-off pivot 19 cm ahead, both on the floor
    // (to the 0.5 mm); the animation slides the foot 4 mm a frame and turns it 1 deg a frame (a turn)
    const s = createFootLock()
    const at = (i: number): FootFrame => {
      const yaw = (i * Math.PI) / 180, z = i * 0.004
      const p = (d: number, y: number) => ({ x: Math.sin(yaw) * d, y, z: z + Math.cos(yaw) * d })
      const noise = i % 2 ? 0.0005 : -0.0005
      return frame(z, { heel: p(-0.06, 0.0005 + noise), ball: p(0.19, 0.0005 - noise) })
    }
    let out = updateFootLock(s, at(0))
    const start = { x: out.x, z: out.z }
    const probe = (i: number, o: { x: number; z: number }) => {
      // where the probe the lock started on (the lower one at frame 0: the heel) ends up with the correction
      const f = at(i)
      return { x: f.heel.x + (o.x - f.ankle.x), z: f.heel.z + (o.z - f.ankle.z) }
    }
    const heel0 = probe(0, start)
    for (let i = 1; i <= 30; i++) out = updateFootLock(s, at(i))
    expect(out.weight).toBeCloseTo(1, 2)
    const heel = probe(30, out)
    expect(Math.hypot(heel.x - heel0.x, heel.z - heel0.z)).toBeLessThan(0.01)
  })

  it('never leaves a sole under the ground: a blended heel 4 cm into the floor is raised onto it', () => {
    const s = createFootLock()
    const sunk = frame(0, { heel: { x: 0, y: -0.04, z: -0.05 }, ball: { x: 0, y: 0.03, z: 0.11 }, ankle: { x: 0, y: 0.06, z: 0 } })
    const out = updateFootLock(s, sunk)
    expect(out.y).toBeCloseTo(0.1, 4) // ankle raised by the 4 cm the heel was under
    expect(out.floor).toBeCloseTo(0.04, 4)
    const above = updateFootLock(createFootLock(), frame(0, { heel: { x: 0, y: 0.05, z: -0.05 }, ball: { x: 0, y: 0.06, z: 0.11 } }))
    expect(above.floor).toBe(0)
  })

  it('a held foot the leg can no longer reach (a sharp turn) lets go with a lifted step', () => {
    const s = createFootLock()
    for (let i = 0; i <= 10; i++) updateFootLock(s, frame(i * 0.004))
    expect(s.locked).toBe(true)
    stepOut(s)
    const out = updateFootLock(s, frame(0.044))
    expect(s.locked).toBe(false)
    expect(out.stepping).toBe(true)
    expect(out.y).toBeGreaterThan(0.1) // lifted, not dragged
  })

  it('a step lands on a fixed spot: it locks once it has travelled and comes straight down, while the animation slides on', () => {
    const s = createFootLock()
    for (let i = 0; i <= 10; i++) updateFootLock(s, frame(i * 0.004))
    stepOut(s)
    // the animation keeps its foot on the ground and slides it 1 cm a frame (a run stopping)
    let prev = updateFootLock(s, frame(0.05)), lockedAt = -1
    for (let i = 1; i < 30 && lockedAt < 0; i++) {
      const out = updateFootLock(s, frame(0.05 + i * 0.01))
      expect(Math.abs(out.y - prev.y)).toBeLessThan(0.015) // a lifted arc, no pop
      if (s.locked) {
        lockedAt = i
        expect(Math.abs(out.z - prev.z)).toBeLessThan(0.002) // held where it was drawn, not a frame on
      }
      prev = out
    }
    expect(lockedAt).toBeGreaterThan(0)
    expect(lockedAt * dt).toBeLessThanOrEqual(FOOT_LOCK.stepTravel * FOOT_LOCK.step + dt) // once it has travelled
    // the rest of the lift comes straight down on the held spot, while the animation slides on
    const z = prev.z
    for (let i = 1; i <= 12; i++) {
      const out = updateFootLock(s, frame(0.05 + (lockedAt + i) * 0.01))
      expect(Math.abs(out.z - z)).toBeLessThan(0.001)
      expect(out.y).toBeLessThanOrEqual(prev.y + 1e-9)
      prev = out
    }
    expect(prev.y).toBeCloseTo(0.1, 3) // down on the ground
  })

  it('a step that lands on a zero-length frame (two renders in one tick) still gives finite heights', () => {
    const s = createFootLock()
    for (let i = 0; i <= 10; i++) updateFootLock(s, frame(i * 0.004))
    stepOut(s)
    s.weight = 1 - Math.min(1, Math.max(FOOT_LOCK.stepDown, FOOT_LOCK.stepTravel) + 0.05) // past the lift
    const outs = [updateFootLock(s, frame(0.05, { dt: 0 })), updateFootLock(s, frame(0.05)), updateFootLock(s, frame(0.05))]
    expect(s.locked).toBe(true)
    for (const o of outs) expect(Number.isFinite(o.y)).toBe(true)
  })

  it('a foot the animation sweeps along the ground (a turnaround blend) locks where it touches and holds', () => {
    const s = createFootLock()
    const air = (z: number) => frame(z, { heel: { x: 0, y: 0.06, z: z - 0.05 }, ball: { x: 0, y: 0.07, z: z + 0.11 }, ankle: { x: 0, y: 0.16, z } })
    updateFootLock(s, air(0))
    let out = updateFootLock(s, frame(0.26)) // 26 cm in one frame, now on the ground
    expect(s.locked).toBe(true)
    expect(out.stepping).toBe(false)
    for (let i = 1; i <= 20; i++) out = updateFootLock(s, frame(0.26 + i * 0.004)) // then a slow slide
    expect(s.locked).toBe(true)
    expect(Math.abs(out.z - 0.26)).toBeLessThan(0.005)
  })

  it('holds the heading of a planted foot while the body turns (its toe does not sweep the ground)', () => {
    const s = createFootLock()
    for (let i = 0; i < 5; i++) updateFootLock(s, frame(0, { yaw: 0.2 })) // landed, lock fully in
    const out = updateFootLock(s, frame(0, { yaw: 0.45 })) // the body (and the animated foot) turned 0.25 rad
    expect(out.turn).toBeCloseTo(-0.25, 6) // turned back onto the heading it landed with
    expect(out.pivot.x).toBeCloseTo(0, 6) // about the held sole point (the heel here)
    expect(out.pivot.z).toBeCloseTo(-0.05, 6)
  })

  it('hands over from heel to pivot without a jump while it holds a heading', () => {
    const s = createFootLock()
    for (let i = 0; i < 5; i++) updateFootLock(s, frame(0, { yaw: 0 }))
    // the body turns 0.3 rad over the planted foot: the animated foot turns about its ankle
    const turned = (heelY: number, ballY: number): FootFrame => {
      const a = 0.3, rot = (x: number, z: number) => ({ x: x * Math.cos(a) + z * Math.sin(a), z: -x * Math.sin(a) + z * Math.cos(a) })
      const h = rot(0, -0.05), b = rot(0, 0.11)
      return frame(0, { yaw: a, heel: { x: h.x, y: heelY, z: h.z }, ball: { x: b.x, y: ballY, z: b.z } })
    }
    const before = updateFootLock(s, turned(0.004, 0.006))
    // where the ball really is in that corrected pose: about the held heel, turned back by `turn`
    const ballNow = (() => {
      const f = turned(0.004, 0.006)
      const x = f.ball.x - (f.ankle.x - before.x) * 0, z = f.ball.z
      const px = before.pivot.x, pz = before.pivot.z, c = Math.cos(before.turn), sn = Math.sin(before.turn)
      const dx = x - (f.heel.x - before.pivot.x) - px, dz = z - (f.heel.z - before.pivot.z) - pz
      return { x: px + dx * c + dz * sn, z: pz - dx * sn + dz * c }
    })()
    const after = updateFootLock(s, turned(0.03, 0.002)) // heel up: the pivot takes over
    expect(s.probe).toBe(1)
    expect(Math.hypot(after.pivot.x - ballNow.x, after.pivot.z - ballNow.z)).toBeLessThan(0.002)
  })

  it('steps when the body has turned too far over a planted foot', () => {
    const s = createFootLock()
    updateFootLock(s, frame(0, { yaw: 0 }))
    const out = updateFootLock(s, frame(0, { yaw: FOOT_LOCK.maxTwist + 0.05 }))
    expect(s.locked).toBe(false)
    expect(out.stepping).toBe(true)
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

  it('a foot dragged past the release distance while the other foot steps holds, then steps: it never glides', () => {
    const s = createFootLock()
    updateFootLock(s, frame(0))
    // the body carries on (a stop) while the other foot is in the air: hold on, even past maxSlip
    let out = updateFootLock(s, frame(0))
    for (let i = 1; i <= 15; i++) out = updateFootLock(s, frame(i * 0.022, { otherStepping: true }))
    expect(out.weight).toBe(1)
    expect(Math.abs(out.z)).toBeLessThan(0.005)
    // the other foot has landed: this one lets go with a lifted step, never a slide on the ground
    let lifted = 0
    let frames = 0
    do {
      out = updateFootLock(s, frame(0.33))
      if (out.weight > 0) expect(out.stepping).toBe(true) // released in the air, not dragged on the ground
      lifted = Math.max(lifted, out.y - 0.1)
    } while (out.weight > 0 && ++frames < 60)
    expect(out.weight).toBe(0)
    expect(lifted).toBeGreaterThan(0.02)
  })

  it('steps anyway past the hard limit, so the leg never overstretches', () => {
    const s = createFootLock()
    let worst = 0
    for (let i = 0; i < 60; i++) {
      const out = updateFootLock(s, frame(i * 0.02, { otherStepping: true }))
      worst = Math.max(worst, Math.abs(out.z - i * 0.02))
    }
    expect(worst).toBeLessThanOrEqual(FOOT_LOCK.hardSlip + 1e-6)
  })

  it('a jump in place (Celebrate): lets go in the air without a step, and lands where the animation puts the foot', () => {
    // standing still, the foot is held; the clip lifts it 16 cm and brings it back 1 cm forward
    const s = createFootLock()
    const at = (h: number, z: number) => frame(z, { bodySpeed: 0, heel: { x: 0, y: 0.005 + h, z: z - 0.05 },
      ball: { x: 0, y: 0.012 + h, z: z + 0.11 }, ankle: { x: 0, y: 0.1 + h, z } })
    for (let i = 0; i < 10; i++) updateFootLock(s, at(0, 0))
    let prev = updateFootLock(s, at(0, 0))
    let minW = 1
    for (let i = 1; i <= 40; i++) {
      const h = 0.16 * Math.sin((Math.PI * i) / 40), z = (0.01 * i) / 40
      const out = updateFootLock(s, at(h, z))
      expect(out.stepping).toBe(false) // no step in the air: the body is not moving away
      expect(Math.hypot(out.x - prev.x, out.z - prev.z)).toBeLessThan(0.005) // no snap, up, down or at the landing
      minW = Math.min(minW, out.weight)
      prev = out
    }
    expect(minW).toBe(0) // the lock is off at the top of the jump
    const landed = updateFootLock(s, at(0, 0.01))
    expect(landed.weight).toBe(1)
    expect(Math.abs(landed.z - 0.01)).toBeLessThan(0.001) // held where it landed (as drawn the frame before), not where it took off
  })
})
