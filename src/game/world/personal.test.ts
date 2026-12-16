import { Box3, Euler, Matrix4, Quaternion, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { projects } from '../../data/portfolio'
import { INTERACT_RADIUS } from '../interaction/zones'
import { allBlockers } from './blockers'
import { FLOOR_CLEAR_HEIGHT, type Part } from './buildingKit'
import { courtBlockers } from './court'
import { courtLotBlockers } from './courtLot'
import { CAPSULE_RADIUS, COURT_GATE, SPAWN_XZ, buildings, landmarks, walkables, zones } from './district'
import { npcBlockers } from './life'
import { floodFill } from './navgrid'
import {
  CAT_SLEEP, CAT_WAKE, FLAGS, POSTER, TICKER, catStart, fixtureBlockers, fixtureFootprint, fixtures, stepCat, tickerText,
} from './personal'
import { propBlockers, propFootprint, props } from './props'
import { contains, inflate, overlaps, type Rect } from './rect'

const WORLD = { x0: -80, z0: -120, x1: 80, z1: 50 }
const rectDistance = (r: Rect, x: number, z: number) =>
  Math.hypot(Math.max(r.x0 - x, 0, x - r.x1), Math.max(r.z0 - z, 0, z - r.z1))

function partBounds(p: Part) {
  const m = new Matrix4().compose(new Vector3(...p.pos), new Quaternion().setFromEuler(new Euler(...(p.rot ?? [0, 0, 0]))), new Vector3(...p.size))
  return new Box3(new Vector3(-0.5, -0.5, -0.5), new Vector3(0.5, 0.5, 0.5)).applyMatrix4(m)
}

describe('personal touches: placement', () => {
  const ids = fixtures.map((f) => f.id)

  it('has the Senegal and personal set pieces', () => {
    expect(ids).toEqual(expect.arrayContaining(['flag-mast', 'baobab', 'car-rapide', 'dumpster', 'arcade', 'sound', 'easel', 'ticker', 'cat-crates']))
  })

  it('stands on walkable ground, out of buildings, props, the court fence and each other', () => {
    const solid = fixtureBlockers()
    for (const f of fixtures) {
      const r = fixtureFootprint(f)
      expect(walkables.some((w) => contains(w.rect, r.x0, r.z0) && contains(w.rect, r.x1, r.z1)), f.id).toBe(true)
      for (const b of buildings) expect(overlaps(r, b.rect), `${f.id} in ${b.id}`).toBe(false)
      for (const p of props) expect(overlaps(r, propFootprint(p)), `${f.id} × ${p.kind}@${p.x},${p.z}`).toBe(false)
      for (const c of courtLotBlockers()) expect(overlaps(r, c), `${f.id} × court`).toBe(false)
      for (const n of npcBlockers()) expect(overlaps(r, n), `${f.id} × npc`).toBe(false)
    }
    for (let i = 0; i < solid.length; i++) for (let j = i + 1; j < solid.length; j++) expect(overlaps(solid[i]!, solid[j]!)).toBe(false)
  })

  it('keeps every E prompt and the spawn clear', () => {
    for (const f of fixtures) {
      const r = fixtureFootprint(f)
      for (const z of zones) expect(rectDistance(r, z.x, z.z), `${f.id} near ${z.key ?? z.id}`).toBeGreaterThan(INTERACT_RADIUS * 0.8)
      expect(rectDistance(r, SPAWN_XZ.x, SPAWN_XZ.z), `${f.id} near spawn`).toBeGreaterThan(2.5)
    }
  })

  it('keeps the district walkable, with the lane to the court free', () => {
    const solid = [...allBlockers(), ...npcBlockers()].map((r) => inflate(r, CAPSULE_RADIUS))
    const fill = floodFill(SPAWN_XZ, WORLD, 0.25, (x, z) => solid.some((r) => contains(r, x, z)))
    expect(fill.touchesBorder).toBe(false)
    for (const z of zones) expect(fill.reaches(z.x, z.z), z.key ?? z.id).toBe(true)
    expect(fill.reaches(COURT_GATE.x, COURT_GATE.z)).toBe(true)
    for (let z = -15; z >= -60; z -= 0.5) for (const x of [-1, 0, 1]) expect(fill.reaches(x, z), `lane ${x},${z}`).toBe(true)
    // the west street and the alley stay passable past the car rapide and the dumpster
    expect(fill.reaches(-45, 0)).toBe(true)
    expect(fill.reaches(44, 0)).toBe(true)
  })

  it('adds its footprints to the player blockers', () => {
    const all = allBlockers()
    for (const r of fixtureBlockers()) expect(all).toContainEqual(r)
    expect(all.length).toBe(fixtureBlockers().length + propBlockers().length + courtLotBlockers().length + courtBlockers().length + buildings.length)
  })

  it('collides like it looks: below head height every piece fits in its colliders', () => {
    for (const f of fixtures) {
      const boxes = f.colliders.map((c) => c.rect)
      for (const part of f.worldParts) {
        const b = partBounds(part)
        if (b.min.y >= FLOOR_CLEAR_HEIGHT) continue
        const inside = boxes.some((r) => b.min.x >= r.x0 - 0.03 && b.max.x <= r.x1 + 0.03 && b.min.z >= r.z0 - 0.03 && b.max.z <= r.z1 + 0.03)
        expect(inside, `${f.id}/${part.tag}`).toBe(true)
      }
    }
  })

  it('replaces the plaza tree in front of Parcours with the baobab', () => {
    const baobab = fixtures.find((f) => f.id === 'baobab')!
    expect(props.some((p) => p.kind === 'tree' && Math.hypot(p.x - baobab.x, p.z - baobab.z) < 2)).toBe(false)
  })
})

describe('flags', () => {
  const journeyDoor = landmarks.find((l) => l.section === 'journey')!.door

  it('flies the Senegal flag on a mast in front of Parcours and a smaller one on its facade', () => {
    const [mast, facade] = FLAGS
    expect(FLAGS).toHaveLength(2)
    expect(Math.hypot(mast!.hoist[0] - journeyDoor.x, mast!.hoist[2] - journeyDoor.z)).toBeLessThan(6)
    expect(facade!.size[0] * facade!.size[1]).toBeLessThan(mast!.size[0] * mast!.size[1])
    for (const f of FLAGS) {
      expect(f.size[0] / f.size[1]).toBeCloseTo(1.5)
      // the whole cloth flies above head and camera height
      expect(f.hoist[1] - f.size[1]).toBeGreaterThan(2.6)
    }
  })
})

describe('poster and LED ticker', () => {
  it('adds a second contact prompt in front of the job-search poster', () => {
    const extra = zones.filter((z) => z.id === 'contact')
    expect(extra).toHaveLength(2)
    const poster = extra.find((z) => z.key === 'contact-poster')!
    expect(Math.hypot(poster.x - POSTER.pos[0], poster.z - POSTER.pos[2])).toBeLessThan(2.2)
    expect(new Set(zones.map((z) => z.key ?? z.id)).size).toBe(zones.length)
  })

  it('scrolls every project title on the ticker, without the owner’s name', () => {
    const text = tickerText(projects.map((p) => p.title))
    for (const p of projects) expect(text).toContain(p.title.replace(/^gatta\s*—\s*/i, '').toUpperCase())
    expect(text).not.toMatch(/gatta/i)
    expect(TICKER.size[0]).toBeGreaterThan(2)
  })
})

describe('the alley cat (easter egg)', () => {
  it('sleeps until the player comes close, then stays awake a little after they leave', () => {
    let s = catStart()
    expect(s.mode).toBe('sleep')
    s = stepCat(s, CAT_WAKE + 1, 0.5)
    expect(s.mode).toBe('sleep')
    s = stepCat(s, CAT_WAKE - 0.5, 0.1)
    expect(s.mode).toBe('awake')
    // between the thresholds: stays awake (hysteresis)
    for (let i = 0; i < 50; i++) s = stepCat(s, (CAT_WAKE + CAT_SLEEP) / 2, 0.1)
    expect(s.mode).toBe('awake')
    // far away: falls asleep again after a short delay, not instantly
    s = stepCat(s, CAT_SLEEP + 1, 0.1)
    expect(s.mode).toBe('awake')
    for (let i = 0; i < 40; i++) s = stepCat(s, CAT_SLEEP + 1, 0.1)
    expect(s.mode).toBe('sleep')
  })

  it('eases its head up when awake and down when asleep, frame-rate independent', () => {
    const run = (dt: number) => {
      let s = catStart()
      for (let t = 0; t < 0.6; t += dt) s = stepCat(s, 1, dt)
      return s.look
    }
    expect(run(1 / 30)).toBeGreaterThan(0.8)
    expect(Math.abs(run(1 / 30) - run(1 / 144))).toBeLessThan(0.05)
  })
})
