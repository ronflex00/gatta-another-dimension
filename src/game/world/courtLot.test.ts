import { Box3, Euler, Matrix4, Quaternion, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { allBlockers } from './blockers'
import { FLOOR_CLEAR_HEIGHT, type Part } from './buildingKit'
import { COURT_AREA, COURT_SIGN, FLOOD_POOLS, courtLotBlockers, courtLotParts } from './courtLot'
import { CAPSULE_RADIUS, COURT_GATE, SPAWN_XZ, buildings, walkables, zones } from './district'
import { floodFill } from './navgrid'
import { propBlockers } from './props'
import { contains, inflate, overlaps } from './rect'

const WORLD = { x0: -80, z0: -120, x1: 80, z1: 50 }
const solid = allBlockers().map((r) => inflate(r, CAPSULE_RADIUS))
const fill = floodFill(SPAWN_XZ, WORLD, 0.25, (x, z) => solid.some((r) => contains(r, x, z)))
const lot = walkables.find((w) => w.id === 'court-lot')!.rect

function bounds(p: Part) {
  const m = new Matrix4().compose(new Vector3(...p.pos), new Quaternion().setFromEuler(new Euler(...(p.rot ?? [0, 0, 0]))), new Vector3(...p.size))
  return new Box3(new Vector3(-0.5, -0.5, -0.5), new Vector3(0.5, 0.5, 0.5)).applyMatrix4(m)
}

describe('court lot (placeholder until the court arrives)', () => {
  it('stays inside the lot and clear of buildings and props', () => {
    for (const r of courtLotBlockers()) {
      expect(contains(lot, r.x0, r.z0) && contains(lot, r.x1, r.z1), JSON.stringify(r)).toBe(true)
      for (const b of buildings) expect(overlaps(r, b.rect), b.id).toBe(false)
      for (const p of propBlockers()) expect(overlaps(r, p), `prop ${JSON.stringify(p)}`).toBe(false)
    }
  })

  it('lets the player walk from the spawn through the gate into the fenced court', () => {
    expect(fill.touchesBorder).toBe(false)
    expect(fill.reaches(COURT_GATE.x, COURT_GATE.z)).toBe(true)
    const c = { x: (COURT_AREA.x0 + COURT_AREA.x1) / 2, z: (COURT_AREA.z0 + COURT_AREA.z1) / 2 }
    expect(fill.reaches(c.x, c.z)).toBe(true)
    for (const z of zones) expect(fill.reaches(z.x, z.z), z.id).toBe(true)
  })

  it('fences the court on every side but the one facing the main street', () => {
    const fence = courtLotBlockers()
    const blocked = (x: number, z: number) => fence.some((r) => contains(inflate(r, CAPSULE_RADIUS), x, z))
    const mid = (COURT_AREA.x0 + COURT_AREA.x1) / 2
    const midZ = (COURT_AREA.z0 + COURT_AREA.z1) / 2
    expect(blocked(COURT_AREA.x0, midZ)).toBe(true)
    expect(blocked(COURT_AREA.x1, midZ)).toBe(true)
    expect(blocked(mid, COURT_AREA.z0)).toBe(true)
    expect(blocked(mid, COURT_AREA.z1)).toBe(false) // the opening, straight ahead from the street
  })

  it('collides like it looks below head height', () => {
    const boxes = courtLotBlockers().map((r) => inflate(r, 0.03))
    for (const p of courtLotParts()) {
      const b = bounds(p)
      if (b.min.y >= FLOOR_CLEAR_HEIGHT) continue
      const inside = boxes.some((r) => b.min.x >= r.x0 && b.max.x <= r.x1 && b.min.z >= r.z0 && b.max.z <= r.z1)
      expect(inside, `${p.tag} at ${p.pos.join(',')}`).toBe(true)
    }
  })

  it('aims one light pool per floodlight inside the fenced court', () => {
    expect(FLOOD_POOLS).toHaveLength(4)
    for (const p of FLOOD_POOLS) expect(contains(COURT_AREA, p.x, p.z), JSON.stringify(p)).toBe(true)
  })

  it('hangs the GATTA STREETBALL sign over the entrance, facing the plaza', () => {
    expect(COURT_SIGN.text).toBe('GATTA STREETBALL')
    expect(COURT_SIGN.pos[1]).toBeGreaterThan(4)
    expect(Math.abs(COURT_SIGN.pos[0])).toBeLessThan(0.5)
    expect(COURT_SIGN.pos[2]).toBeGreaterThan(COURT_AREA.z1)
    expect(COURT_SIGN.pos[2]).toBeLessThan(COURT_GATE.z + 3)
    expect(COURT_SIGN.rotY).toBe(0) // faces +z, i.e. down the main street towards the plaza
  })
})
