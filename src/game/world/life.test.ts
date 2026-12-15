import { describe, expect, it } from 'vitest'
import { INTERACT_RADIUS } from '../interaction/zones'
import { allBlockers } from './blockers'
import { CAPSULE_RADIUS, COURT_GATE, SPAWN_XZ, walkables, zones } from './district'
import {
  FLOCK_HOMES, NPC_SIZE, PLAZA_LEAVES, SCARE_RADIUS, cloudX, createFlock, leafPose, npcBlockers, npcs, smokePuff, stepFlock,
} from './life'
import { floodFill } from './navgrid'
import { contains, inflate, overlaps } from './rect'

const step = (flock: ReturnType<typeof createFlock>, player: { x: number; z: number }, seconds: number) => {
  for (let t = 0; t < seconds; t += 1 / 60) stepFlock(flock, player, 1 / 60)
}
const FAR = { x: 500, z: 500 }

describe('pigeons', () => {
  it('peck around their home while nobody comes close', () => {
    const home = { x: 0, z: 0 }
    const f = createFlock(home, 6, 1)
    step(f, FAR, 5)
    for (const b of f.birds) {
      expect(b.state).toBe('ground')
      expect(b.y).toBe(0)
      expect(Math.hypot(b.x - home.x, b.z - home.z)).toBeLessThan(2)
    }
  })

  it('scatter up and away when the player walks into them', () => {
    const f = createFlock({ x: 0, z: 0 }, 6, 2)
    step(f, { x: 0.3, z: 0 }, 1)
    for (const b of f.birds) {
      expect(b.state).not.toBe('ground')
      expect(b.y).toBeGreaterThan(1)
    }
  })

  it('come back and land once the player has left', () => {
    const f = createFlock({ x: 0, z: 0 }, 5, 3)
    step(f, { x: 0, z: 0 }, 1)
    step(f, FAR, 20)
    for (const b of f.birds) {
      expect(b.state).toBe('ground')
      expect(b.y).toBe(0)
    }
  })

  it('keep circling overhead while the player lingers nearby', () => {
    const f = createFlock({ x: 0, z: 0 }, 5, 4)
    step(f, { x: 0, z: 0 }, 1)
    step(f, { x: SCARE_RADIUS + 1, z: 0 }, 20)
    for (const b of f.birds) expect(b.state).toBe('circling')
  })

  it('never goes underground and is deterministic', () => {
    const a = createFlock({ x: 0, z: 0 }, 5, 5)
    const b = createFlock({ x: 0, z: 0 }, 5, 5)
    for (let i = 0; i < 1200; i++) {
      const p = { x: Math.sin(i / 90) * 6, z: 0 }
      stepFlock(a, p, 1 / 60)
      stepFlock(b, p, 1 / 60)
      for (const bird of a.birds) expect(bird.y).toBeGreaterThanOrEqual(0)
    }
    expect(a).toEqual(b)
  })

  it('nests on open ground, away from prompts', () => {
    for (const h of FLOCK_HOMES) {
      expect(walkables.some((w) => contains(w.rect, h.x, h.z))).toBe(true)
      for (const z of zones) expect(Math.hypot(h.x - z.x, h.z - z.z), z.id).toBeGreaterThan(INTERACT_RADIUS + 1.5)
    }
  })
})

describe('ambient motion', () => {
  it('drifts clouds and wraps them around the sky', () => {
    expect(cloudX(0, 0)).toBe(0)
    expect(cloudX(10, 0)).toBeGreaterThan(cloudX(0, 0))
    for (let t = 0; t < 20000; t += 137) expect(Math.abs(cloudX(t, 120))).toBeLessThanOrEqual(260)
  })

  it('grows each smoke puff from nothing and fades it back to nothing', () => {
    expect(smokePuff(0, 0, 6).scale).toBeCloseTo(0)
    const mid = smokePuff(0.5 / 0.25, 0, 6) // half a life at the puff rate
    expect(mid.scale).toBeGreaterThan(0.5)
    expect(mid.rise).toBeGreaterThan(1)
    for (let t = 0; t < 30; t += 0.07) {
      const p = smokePuff(t, 3, 6)
      expect(p.scale).toBeGreaterThanOrEqual(0)
      expect(p.rise).toBeGreaterThanOrEqual(0)
    }
  })

  it('keeps falling leaves over the plaza', () => {
    for (let i = 0; i < 20; i++) for (let t = 0; t < 60; t += 0.5) {
      const l = leafPose(t, i)
      expect(contains(PLAZA_LEAVES, l.x, l.z), `${i}@${t}`).toBe(true)
      expect(l.y).toBeGreaterThanOrEqual(0)
    }
  })
})

describe('passers-by', () => {
  it('stand on open ground, away from prompts, the spawn and every other blocker', () => {
    expect(npcs.length).toBeGreaterThanOrEqual(4)
    for (const n of npcs) {
      const f = npcBlockers().find((r) => contains(r, n.x, n.z))!
      expect(walkables.some((w) => contains(w.rect, f.x0, f.z0) && contains(w.rect, f.x1, f.z1))).toBe(true)
      for (const z of zones) expect(Math.hypot(n.x - z.x, n.z - z.z), z.id).toBeGreaterThan(INTERACT_RADIUS + NPC_SIZE)
      expect(Math.hypot(n.x - SPAWN_XZ.x, n.z - SPAWN_XZ.z)).toBeGreaterThan(3)
      for (const r of allBlockers()) expect(overlaps(f, r), `npc at ${n.x},${n.z}`).toBe(false)
    }
  })

  it('never blocks the way to a section or the court', () => {
    const solid = [...allBlockers(), ...npcBlockers()].map((r) => inflate(r, CAPSULE_RADIUS))
    const fill = floodFill(SPAWN_XZ, { x0: -80, z0: -120, x1: 80, z1: 50 }, 0.25, (x, z) => solid.some((r) => contains(r, x, z)))
    for (const z of zones) expect(fill.reaches(z.x, z.z), z.id).toBe(true)
    expect(fill.reaches(COURT_GATE.x, COURT_GATE.z)).toBe(true)
  })
})
