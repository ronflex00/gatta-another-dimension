import { Box3, Euler, Matrix4, Quaternion, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { INTERACT_RADIUS } from '../interaction/zones'
import { FLOOR_CLEAR_HEIGHT, type Part } from './buildingKit'
import { CAPSULE_RADIUS, COURT_GATE, SPAWN_XZ, buildingBlockers, buildings, walkables, zones } from './district'
import { sidewalkSteps } from './ground'
import { floodFill } from './navgrid'
import { PROP_KINDS, PROP_SIZE, cableParts, cables, generateProps, propBlockers, propFootprint, propParts, props } from './props'
import { contains, inflate, overlaps, type Rect } from './rect'

/** Exact axis-aligned bounds of a (possibly rotated) part box. */
function partBounds(p: Part) {
  const m = new Matrix4().compose(new Vector3(...p.pos), new Quaternion().setFromEuler(new Euler(...(p.rot ?? [0, 0, 0]))), new Vector3(...p.size))
  return new Box3(new Vector3(-0.5, -0.5, -0.5), new Vector3(0.5, 0.5, 0.5)).applyMatrix4(m)
}

const WORLD = { x0: -80, z0: -120, x1: 80, z1: 50 }
const rectDistance = (r: Rect, x: number, z: number) =>
  Math.hypot(Math.max(r.x0 - x, 0, x - r.x1), Math.max(r.z0 - z, 0, z - r.z1))

describe('street props', () => {
  it('is generated the same way on every load', () => {
    expect(generateProps()).toEqual(generateProps())
  })

  it('dresses the street with every kind of prop', () => {
    for (const k of PROP_KINDS) expect(props.some((p) => p.kind === k), k).toBe(true)
  })

  it('only stands on walkable ground, never in a building', () => {
    for (const p of props) {
      const f = propFootprint(p)
      expect(walkables.some((w) => contains(w.rect, f.x0, f.z0) && contains(w.rect, f.x1, f.z1)), `${p.kind} at ${p.x},${p.z}`).toBe(true)
      for (const b of buildings) expect(overlaps(f, b.rect), `${p.kind} in ${b.id}`).toBe(false)
    }
  })

  it('stands on the ground surface: raised onto sidewalks, flush elsewhere', () => {
    const steps = sidewalkSteps(walkables)
    for (const p of props) {
      const step = steps.find((s) => contains(s.rect, p.x, p.z))
      expect(p.y, `${p.kind} at ${p.x},${p.z}`).toBeCloseTo(step ? step.height : 0)
    }
    expect(props.some((p) => p.y > 0)).toBe(true)
  })

  it('never stacks two props in the same spot', () => {
    for (const a of props) for (const b of props) {
      if (a !== b) expect(overlaps(propFootprint(a), propFootprint(b)), `${a.kind}@${a.x},${a.z} × ${b.kind}@${b.x},${b.z}`).toBe(false)
    }
  })

  it('keeps every E prompt and the spawn clear', () => {
    for (const p of props) {
      const f = propFootprint(p)
      for (const z of zones) expect(rectDistance(f, z.x, z.z), `${p.kind} near ${z.id}`).toBeGreaterThan(INTERACT_RADIUS * 0.8)
      expect(rectDistance(f, SPAWN_XZ.x, SPAWN_XZ.z), `${p.kind} near spawn`).toBeGreaterThan(2.5)
    }
  })

  it('keeps the district walkable with the props in place', () => {
    const solid = [...buildingBlockers(), ...propBlockers()].map((r) => inflate(r, CAPSULE_RADIUS))
    const fill = floodFill(SPAWN_XZ, WORLD, 0.25, (x, z) => solid.some((r) => contains(r, x, z)))
    expect(fill.touchesBorder).toBe(false)
    for (const z of zones) expect(fill.reaches(z.x, z.z), z.id).toBe(true)
    expect(fill.reaches(COURT_GATE.x, COURT_GATE.z)).toBe(true)
    // a free lane down the middle of the main street: the path to the court is never cluttered
    for (let z = -15; z >= -60; z -= 0.5) for (const x of [-1, 0, 1]) expect(fill.reaches(x, z), `lane ${x},${z}`).toBe(true)
  })

  it('collides like it looks: below head height every piece fits in its footprint', () => {
    for (const k of PROP_KINDS) {
      const [w, h, d] = PROP_SIZE[k]
      for (const part of propParts(k)) {
        const b = partBounds(part)
        if (b.min.y >= FLOOR_CLEAR_HEIGHT) continue
        expect(Math.max(-b.min.x, b.max.x), `${k}/${part.tag} x`).toBeLessThanOrEqual(w / 2 + 0.02)
        expect(Math.max(-b.min.z, b.max.z), `${k}/${part.tag} z`).toBeLessThanOrEqual(d / 2 + 0.02)
        expect(b.max.y, `${k}/${part.tag} top`).toBeLessThanOrEqual(Math.max(h, FLOOR_CLEAR_HEIGHT) + 0.01)
      }
    }
  })

  it('hangs cables between facades, well above the player and the camera', () => {
    expect(cables.length).toBeGreaterThanOrEqual(4)
    const onFacade = (x: number, z: number) => buildings.some((b) => rectDistance(b.rect, x, z) < 0.3)
    for (const c of cables) {
      expect(onFacade(c.a[0], c.a[2]) && onFacade(c.b[0], c.b[2]), JSON.stringify(c)).toBe(true)
      for (const part of cableParts(c)) expect(part.pos[1], 'cable sag').toBeGreaterThan(5)
    }
  })
})
