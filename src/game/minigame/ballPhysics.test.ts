import { describe, expect, it } from 'vitest'
import { BALL, FLOOR_TOP, HOOP } from '../world/court'
import { BasketDetector, DT, GRAVITY, createBall, simulate, step, type BallState, type Contact } from './ballPhysics'

const drop = (x: number, y: number, z: number, vx = 0, vy = 0, vz = 0) => createBall([x, y, z], [vx, vy, vz])
// open floor far from the hoop
const OPEN = { x: 4, z: -68 }

function run(b: BallState, seconds: number, onContact?: (c: Contact) => void) {
  for (let t = 0; t < seconds; t += DT) step(b, onContact)
  return b
}

describe('ball physics (fixed step)', () => {
  it('uses real gravity at world scale: a 2 m drop lands after ~0.64 s', () => {
    const b = drop(OPEN.x, FLOOR_TOP + BALL.r + 2, OPEN.z)
    let t = 0
    let landed = -1
    while (t < 2 && landed < 0) {
      step(b, (c) => { if (c.kind === 'floor' && landed < 0) landed = t })
      t += DT
    }
    expect(GRAVITY).toBeCloseTo(-9.81, 2)
    expect(landed).toBeGreaterThan(0.6)
    expect(landed).toBeLessThan(0.68)
  })

  it('bounces credibly on the floor: a 1.8 m drop comes back up to 0.9–1.3 m', () => {
    const b = drop(OPEN.x, FLOOR_TOP + BALL.r + 1.8, OPEN.z)
    let bounced = false
    let apex = 0
    for (let t = 0; t < 2.5; t += DT) {
      step(b, (c) => { if (c.kind === 'floor') bounced = true })
      if (bounced && b.vel[1] > 0) apex = Math.max(apex, b.pos[1] - FLOOR_TOP - BALL.r)
      if (bounced && b.vel[1] < 0 && apex > 0) break
    }
    expect(apex).toBeGreaterThan(0.9)
    expect(apex).toBeLessThan(1.3)
  })

  it('comes to rest and stays still (sleeps, no jitter)', () => {
    const b = drop(OPEN.x, 2.5, OPEN.z, 1.2, 0, 0.4)
    run(b, 12)
    expect(b.asleep).toBe(true)
    const p = [...b.pos]
    run(b, 1)
    expect(b.pos).toEqual(p)
    expect(b.vel).toEqual([0, 0, 0])
    expect(b.pos[1]).toBeCloseTo(FLOOR_TOP + BALL.r, 3)
  })

  it('treats the rim as a ring: a ball dropped down the hoop axis passes through untouched', () => {
    const b = drop(HOOP.x, HOOP.rimY + 1, HOOP.z)
    const kinds: string[] = []
    run(b, 1, (c) => kinds.push(c.kind))
    expect(kinds).not.toContain('rim')
    expect(b.pos[1]).toBeLessThan(HOOP.rimY - 1)
  })

  it('bounces off the rim when the ball lands on its edge', () => {
    const b = drop(HOOP.x + HOOP.rimR + 0.03, HOOP.rimY + 1, HOOP.z)
    const kinds: string[] = []
    run(b, 0.6, (c) => kinds.push(c.kind))
    expect(kinds).toContain('rim')
    expect(b.pos[0]).toBeGreaterThan(HOOP.x + HOOP.rimR) // deflected outwards
  })

  it('bounces off the backboard', () => {
    const b = drop(HOOP.x, HOOP.rimY + 0.4, HOOP.board.z + 1.5, 0, 0, -8)
    const kinds: string[] = []
    run(b, 0.4, (c) => kinds.push(c.kind))
    expect(kinds).toContain('board')
    expect(b.vel[2]).toBeGreaterThan(0)
  })

  it('is deterministic: same start, same trajectory', () => {
    const a = simulate(createBall([1, 2, -70], [-0.6, 7.5, -4.8]), 4)
    const b = simulate(createBall([1, 2, -70], [-0.6, 7.5, -4.8]), 4)
    expect(a.path).toEqual(b.path)
    expect(a.ball.pos).toEqual(b.ball.pos)
  })
})

describe('BasketDetector', () => {
  const hoop = (dx: number, y: number): [number, number, number] => [HOOP.x + dx, y, HOOP.z]
  const feed = (d: BasketDetector, ys: number[], dx = 0) => {
    let n = 0
    for (let i = 1; i < ys.length; i++) if (d.update(hoop(dx, ys[i - 1]!), hoop(dx, ys[i]!))) n++
    return n
  }

  it('counts a ball going down through the hoop once', () => {
    const d = new BasketDetector()
    expect(feed(d, [3.6, 3.3, 3.05, 2.9, 2.7, 2.4])).toBe(1)
    expect(d.made).toBe(true)
  })

  it('never counts twice, even if the ball crosses the sensor again', () => {
    const d = new BasketDetector()
    expect(feed(d, [3.6, 3.0, 2.8, 2.7, 3.2, 3.6, 3.0, 2.8, 2.6])).toBe(1)
  })

  it('does not count a ball that came up through the hoop from below and falls back', () => {
    const d = new BasketDetector()
    expect(feed(d, [2.4, 2.8, 3.1, 3.5, 3.6, 3.3, 3.0, 2.8, 2.5])).toBe(0)
  })

  it('does not count a ball passing outside the ring', () => {
    const d = new BasketDetector()
    expect(feed(d, [3.6, 3.0, 2.6], HOOP.rimR + 0.05)).toBe(0)
  })
})
