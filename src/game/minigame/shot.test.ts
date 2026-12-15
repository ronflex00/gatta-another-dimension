import { describe, expect, it } from 'vitest'
import { HOOP, THREE_PT, KEY } from '../world/court'
import { SHOT, SPOTS, aimAssist, gaugeAt, inPerfectZone, launchAngle, launchVelocity, releasePoint, shootFrom, speedFactor } from './shot'

const hoopDist = (s: { x: number; z: number }) => Math.hypot(s.x - HOOP.x, s.z - HOOP.z)

describe('shooting spots', () => {
  it('has five different spots: two by the key, two mid-range, one behind the arc', () => {
    expect(SPOTS).toHaveLength(5)
    expect(new Set(SPOTS.map((s) => `${s.x},${s.z}`)).size).toBe(5)
    const [a, b, c, d, e] = SPOTS.map(hoopDist) as [number, number, number, number, number]
    for (const near of [a, b]) expect(near).toBeLessThan(3.6)
    for (const mid of [c, d]) { expect(mid).toBeGreaterThan(3.9); expect(mid).toBeLessThan(THREE_PT.r - 0.5) }
    expect(e).toBeGreaterThan(THREE_PT.r + 0.1)
  })

  it('places the near spots next to the key and stays on the court', () => {
    for (const s of SPOTS.slice(0, 2)) expect(Math.abs(Math.abs(s.x) - KEY.w / 2)).toBeLessThan(0.8)
    for (const s of SPOTS) expect(s.z).toBeGreaterThan(-80)
  })

  it('makes the long shot worth 3 and the others 2', () => {
    expect(SPOTS.map((s) => s.points)).toEqual([2, 2, 2, 2, 3])
  })
})

describe('gauge', () => {
  it('fills from 0 to 1 then comes back down while the button is held', () => {
    expect(gaugeAt(0)).toBe(0)
    expect(gaugeAt(SHOT.chargeTime / 2)).toBeCloseTo(0.5, 6)
    expect(gaugeAt(SHOT.chargeTime)).toBeCloseTo(1, 6)
    expect(gaugeAt(SHOT.chargeTime * 1.25)).toBeCloseTo(0.75, 6)
    expect(gaugeAt(SHOT.chargeTime * 2)).toBeCloseTo(0, 6)
  })

  it('has a visible perfect zone near the top', () => {
    const { from, to } = SHOT.perfect
    expect(to - from).toBeGreaterThan(0.08)
    expect(inPerfectZone((from + to) / 2)).toBe(true)
    expect(inPerfectZone(from - 0.01)).toBe(false)
    expect(inPerfectZone(to + 0.01)).toBe(false)
  })

  it('maps the perfect zone to the exact speed and the rest with a light assist', () => {
    expect(speedFactor((SHOT.perfect.from + SHOT.perfect.to) / 2)).toBe(1)
    expect(speedFactor(SHOT.perfect.to)).toBe(1)
    const raw = 1 + (0.2 - SHOT.perfect.center) * SHOT.spread
    const assisted = speedFactor(0.2)
    expect(assisted).toBeLessThan(1)
    expect(Math.abs(assisted - 1)).toBeCloseTo(Math.abs(raw - 1) * (1 - SHOT.assist), 6)
  })

  it('snaps small aim errors and softens big ones', () => {
    expect(aimAssist(0.5 * SHOT.aimSnap)).toBe(0)
    expect(aimAssist(0.1)).toBeCloseTo(0.1 * (1 - SHOT.assist), 6)
    expect(aimAssist(-0.1)).toBeCloseTo(-0.1 * (1 - SHOT.assist), 6)
  })
})

describe('shot trajectory (deterministic physics)', () => {
  const perfect = SHOT.perfect.center

  it('releases the ball above the head, in front of the shooter', () => {
    for (const s of SPOTS) {
      const p = releasePoint(s)
      expect(p[1]).toBeGreaterThan(1.85)
      expect(Math.hypot(p[0] - HOOP.x, p[2] - HOOP.z)).toBeLessThan(hoopDist(s))
    }
  })

  it('drops into the rim at the documented entry angle, with a steeper launch close in', () => {
    for (const s of SPOTS) {
      const r = shootFrom(s, perfect, 0)
      const path = r.sim.path
      const i = path.findIndex((p, k) => k > 0 && path[k - 1]![1] >= HOOP.rimY && p[1] < HOOP.rimY)
      const a = path[i - 1]!
      const b = path[i]!
      const entry = Math.atan2(a[1] - b[1], Math.hypot(b[0] - a[0], b[2] - a[2]))
      expect(Math.abs(entry - SHOT.entryAngle), s.id).toBeLessThan(0.03)
    }
    expect(launchAngle(SPOTS[0]!)).toBeGreaterThan(launchAngle(SPOTS[4]!))
    const v = launchVelocity(SPOTS[2]!, 1, 0)
    expect(Math.atan2(v[1], Math.hypot(v[0], v[2]))).toBeCloseTo(launchAngle(SPOTS[2]!), 6)
  })

  it('scores a perfect shot from every spot', () => {
    for (const s of SPOTS) {
      const r = shootFrom(s, perfect, 0)
      expect(r.made, `${s.id}`).toBe(true)
    }
  })

  it('misses a shot that is far too weak', () => {
    for (const s of SPOTS) expect(shootFrom(s, 0.2, 0).made, s.id).toBe(false)
  })

  it('misses a shot aimed well off the hoop', () => {
    expect(shootFrom(SPOTS[2]!, perfect, 0.15).made).toBe(false)
  })

  it('is deterministic', () => {
    const a = shootFrom(SPOTS[4]!, 0.6, 0.02)
    const b = shootFrom(SPOTS[4]!, 0.6, 0.02)
    expect(a.sim.path).toEqual(b.sim.path)
  })
})

/** Seeded PRNG so the difficulty test is reproducible. */
function mulberry32(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const gauss = (rnd: () => number) => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd())

function averageMakes(timingSigma: number, aimSigma: number, rounds = 60, seed = 7) {
  const rnd = mulberry32(seed)
  let made = 0
  for (let r = 0; r < rounds; r++) {
    for (const s of SPOTS) {
      // the player aims to release in the middle of the perfect zone; human timing and aim scatter
      const t = SHOT.perfect.center * SHOT.chargeTime + gauss(rnd) * timingSigma
      const aim = gauss(rnd) * aimSigma
      if (shootFrom(s, gaugeAt(Math.max(0, t)), aim).made) made++
    }
  }
  return made / rounds
}

describe('difficulty', () => {
  it('lets an average player make about 2 to 3 shots out of 5', () => {
    // average player: ~120 ms timing scatter on the release, ~2.5° of aim scatter
    const m = averageMakes(0.12, (2.5 * Math.PI) / 180)
    expect(m).toBeGreaterThanOrEqual(2)
    expect(m).toBeLessThanOrEqual(3)
  })

  it('rewards a precise player with 4+ out of 5', () => {
    expect(averageMakes(0.03, (0.6 * Math.PI) / 180)).toBeGreaterThanOrEqual(4)
  })
})
