import { describe, expect, it } from 'vitest'
import { Vector3 } from 'three'
import { LOCK_SPRING, createChain, stepChain, type Sphere } from './lockSpring'

/** A hanging lock: anchor at the head, three segments going down and slightly back. */
const REST = [new Vector3(0, 1.7, 0), new Vector3(0, 1.6, -0.03), new Vector3(0, 1.5, -0.05), new Vector3(0, 1.4, -0.06)]
const shifted = (dx: number, dz = 0) => REST.map((p) => p.clone().add(new Vector3(dx, 0, dz)))
const UP = new Vector3(0, 1, 0)
const DT = 1 / 60

function run(chain: ReturnType<typeof createChain>, frames: number, rest: (f: number) => Vector3[], colliders: Sphere[] = [], up = UP) {
  for (let f = 0; f < frames; f++) stepChain(chain, rest(f), up, colliders, DT)
}

describe('lock spring chain', () => {
  it('stays on its rest shape when the head does not move', () => {
    const c = createChain(REST)
    run(c, 120, () => REST)
    c.pos.forEach((p, i) => expect(p.distanceTo(REST[i]!)).toBeLessThan(1e-3))
  })

  it('keeps every segment length', () => {
    const c = createChain(REST)
    run(c, 30, (f) => shifted(f * 0.06)) // 3.6 m/s sideways
    for (let i = 1; i < REST.length; i++) {
      expect(c.pos[i]!.distanceTo(c.pos[i - 1]!)).toBeCloseTo(REST[i]!.distanceTo(REST[i - 1]!), 3)
    }
  })

  it('trails behind when the head starts moving, tips more than roots', () => {
    const c = createChain(REST)
    run(c, 10, (f) => shifted(f * 0.06))
    const rest = shifted(9 * 0.06)
    const lag = c.pos.map((p, i) => rest[i]!.x - p.x)
    expect(lag[3]).toBeGreaterThan(0.01)
    expect(lag[3]).toBeGreaterThan(lag[1]!)
  })

  it('swings past and settles after a sudden stop', () => {
    const c = createChain(REST)
    run(c, 30, (f) => shifted(Math.min(f, 20) * 0.06))
    const end = shifted(20 * 0.06)
    // overshoot: right after the stop the tip carries on forward
    expect(c.pos[3]!.x).toBeGreaterThan(end[3]!.x)
    run(c, 240, () => end)
    expect(c.pos[3]!.distanceTo(end[3]!)).toBeLessThan(0.003)
  })

  it('never enters a collider (the head, the shoulders)', () => {
    const head: Sphere = { c: new Vector3(0, 1.62, 0.09), r: 0.1 }
    const c = createChain(REST)
    // the head moves backward fast: the locks are thrown forward into the face sphere
    run(c, 40, (f) => shifted(0, -Math.min(f, 15) * 0.08), [head])
    for (let f = 0; f < 60; f++) {
      const rest = shifted(0, -15 * 0.08)
      const moved: Sphere = { c: head.c.clone().add(new Vector3(0, 0, -15 * 0.08)), r: head.r }
      stepChain(c, rest, UP, [moved], DT)
      for (let i = 1; i < 4; i++) expect(c.pos[i]!.distanceTo(moved.c)).toBeGreaterThanOrEqual(moved.r - 1e-6)
    }
  })

  it('hangs with gravity when the head tilts', () => {
    // head tipped back 60° (looking up): the rigid rest shape now points forward, gravity pulls the tips down
    const tilt = new Vector3(0, Math.cos(Math.PI / 3), -Math.sin(Math.PI / 3)) // up rotated like the shape
    const rotated = REST.map((p) => {
      const d = p.clone().sub(REST[0]!)
      // rotate (y, z) by -60° about X around the anchor
      const a = -Math.PI / 3
      return new Vector3(d.x, d.y * Math.cos(a) - d.z * Math.sin(a), d.y * Math.sin(a) + d.z * Math.cos(a)).add(REST[0]!)
    })
    const c = createChain(rotated)
    run(c, 240, () => rotated, [], tilt)
    expect(c.pos[3]!.y).toBeLessThan(rotated[3]!.y - 0.01)
  })

  it('never strays further than the cap from the rest shape, even on a violent stop', () => {
    const c = createChain(REST)
    for (let f = 0; f < 60; f++) {
      const rest = shifted(Math.min(f, 20) * 0.1) // 6 m/s, then a dead stop
      stepChain(c, rest, UP, [], DT)
      for (let i = 1; i < 4; i++) expect(c.pos[i]!.distanceTo(rest[i]!)).toBeLessThanOrEqual(LOCK_SPRING.maxDev[i]! + 1e-6)
    }
  })

  it('snaps back to the rest shape after a teleport', () => {
    const c = createChain(REST)
    run(c, 5, () => REST)
    const far = shifted(10)
    stepChain(c, far, UP, [], DT)
    c.pos.forEach((p, i) => expect(p.distanceTo(far[i]!)).toBeLessThan(1e-6))
  })

  it('survives a long frame without exploding', () => {
    const c = createChain(REST)
    stepChain(c, shifted(0.5), UP, [], 0.5)
    for (const p of c.pos) expect(Number.isFinite(p.x + p.y + p.z)).toBe(true)
    expect(c.pos[3]!.distanceTo(shifted(0.5)[3]!)).toBeLessThan(LOCK_SPRING.teleport)
  })
})
