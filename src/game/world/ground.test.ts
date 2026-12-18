import { describe, expect, it } from 'vitest'
import { walkables } from './district'
import { COLLIDER_TILE, groundParts, physicsGround, sidewalkSteps, STEP_LIMIT, tileRect } from './ground'
import { rect } from './rect'
import { contains, inflate } from './rect'

const parts = groundParts(walkables)

describe('groundParts', () => {
  it('covers only walkable ground', () => {
    for (const p of parts) {
      expect(walkables.some((w) => contains(inflate(w.rect, 0.01), p.pos[0], p.pos[2])), `${p.tag} at ${p.pos}`).toBe(true)
    }
  })

  it('stays low enough to walk over (step height of the character controller)', () => {
    for (const p of parts) expect(p.pos[1] + p.size[1] / 2, p.tag).toBeLessThanOrEqual(STEP_LIMIT)
  })

  it('paints the street furniture of a real district', () => {
    const tags = new Set(parts.map((p) => p.tag))
    for (const t of ['asphalt', 'sidewalk', 'curb', 'crosswalk', 'lane-mark', 'manhole', 'paving', 'puddle']) expect(tags, t).toContain(t)
  })

  it('puts puddles on their own glossy layer', () => {
    expect(parts.filter((p) => p.tag === 'puddle').every((p) => p.layer === 'puddle')).toBe(true)
  })
})

describe('sidewalkSteps', () => {
  it('turns every raised sidewalk into a step collider of the same footprint', () => {
    const steps = sidewalkSteps(walkables)
    const sidewalks = parts.filter((p) => p.tag === 'sidewalk')
    expect(steps).toHaveLength(sidewalks.length)
    for (const s of steps) expect(s.height).toBeLessThanOrEqual(STEP_LIMIT)
  })
})

describe('tileRect', () => {
  it('covers a rectangle exactly with tiles no larger than the limit', () => {
    const r = rect(-6, -60, -3.5, -15)
    const tiles = tileRect(r, 2)
    expect(tiles).toHaveLength(2 * 23)
    for (const t of tiles) {
      expect(t.x1 - t.x0).toBeLessThanOrEqual(2 + 1e-9)
      expect(t.z1 - t.z0).toBeLessThanOrEqual(2 + 1e-9)
    }
    const area = tiles.reduce((a, t) => a + (t.x1 - t.x0) * (t.z1 - t.z0), 0)
    expect(area).toBeCloseTo((r.x1 - r.x0) * (r.z1 - r.z0), 9)
    expect(Math.min(...tiles.map((t) => t.x0))).toBe(r.x0)
    expect(Math.max(...tiles.map((t) => t.z1))).toBe(r.z1)
  })

  it('keeps a rectangle already small enough whole', () => {
    expect(tileRect(rect(0, 0, 2, 1.5), 2)).toEqual([rect(0, 0, 2, 1.5)])
  })
})

describe('physicsGround', () => {
  it('is a ground plane and the sidewalk steps cut into small tiles of the same height', () => {
    const g = physicsGround(walkables)
    expect(g.plane).toBe(true)
    for (const b of g.boxes) {
      expect(b.rect.x1 - b.rect.x0).toBeLessThanOrEqual(COLLIDER_TILE + 1e-9)
      expect(b.rect.z1 - b.rect.z0).toBeLessThanOrEqual(COLLIDER_TILE + 1e-9)
      expect(b.top).toBeLessThanOrEqual(STEP_LIMIT)
    }
    const area = (rs: { x0: number; x1: number; z0: number; z1: number }[]) => rs.reduce((a, r) => a + (r.x1 - r.x0) * (r.z1 - r.z0), 0)
    expect(area(g.boxes.map((b) => b.rect))).toBeCloseTo(area(sidewalkSteps(walkables).map((s) => s.rect)), 6)
  })
})
