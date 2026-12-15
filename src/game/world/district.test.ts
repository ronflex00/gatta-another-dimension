import { describe, expect, it } from 'vitest'
import { sections } from '../../data/portfolio'
import { INTERACT_RADIUS, nearestZone } from '../interaction/zones'
import { CAPSULE_RADIUS, COURT_GATE, SPAWN_XZ, buildingBlockers, buildings, landmarks, walkables, zones } from './district'
import { floodFill } from './navgrid'
import { contains, inflate, overlaps } from './rect'

const WORLD = { x0: -80, z0: -120, x1: 80, z1: 50 }
const solid = buildingBlockers().map((r) => inflate(r, CAPSULE_RADIUS))
const blocked = (x: number, z: number) => solid.some((r) => contains(r, x, z))
const fill = floodFill(SPAWN_XZ, WORLD, 0.25, blocked)

describe('district layout', () => {
  it('has one landmark per portfolio section', () => {
    expect(new Set(landmarks.map((l) => l.section))).toEqual(new Set(sections.map((s) => s.id)))
  })

  it('never overlaps two buildings', () => {
    for (const a of buildings) for (const b of buildings) {
      if (a !== b) expect(overlaps(a.rect, b.rect), `${a.id} × ${b.id}`).toBe(false)
    }
  })

  it('keeps streets and the plaza clear of buildings', () => {
    for (const b of buildings) for (const w of walkables) {
      expect(overlaps(b.rect, w.rect), `${b.id} in ${w.id}`).toBe(false)
    }
  })

  it('is closed: the player can never leave the built district', () => {
    expect(fill.count).toBeGreaterThan(1000)
    expect(fill.touchesBorder).toBe(false)
  })

  it('only lets the player walk where ground is drawn', () => {
    for (const p of fill.cells()) {
      expect(walkables.some((w) => contains(inflate(w.rect, 0.3), p.x, p.z)), `stray cell ${p.x},${p.z}`).toBe(true)
    }
  })

  it('reaches every section and the court from the spawn (no soft-lock)', () => {
    for (const z of zones) expect(fill.reaches(z.x, z.z), z.id).toBe(true)
    expect(fill.reaches(COURT_GATE.x, COURT_GATE.z)).toBe(true)
  })

  it('never overlaps two prompts, and spawns away from them', () => {
    for (const a of zones) for (const b of zones) {
      if (a !== b) expect(Math.hypot(a.x - b.x, a.z - b.z), `${a.id}/${b.id}`).toBeGreaterThan(INTERACT_RADIUS * 2)
    }
    expect(nearestZone(SPAWN_XZ.x, SPAWN_XZ.z, zones)).toBeNull()
  })

  it('puts each landmark prompt right in front of its own landmark door', () => {
    for (const z of zones.filter((x) => !x.key)) {
      const l = landmarks.find((m) => m.section === z.id)!
      expect(Math.hypot(z.x - l.door.x, z.z - l.door.z)).toBeLessThan(2.2)
    }
  })
})
