import { describe, expect, it } from 'vitest'
import { buildingParts, publicSpans, FLOOR_CLEAR_HEIGHT } from './buildingKit'
import { buildings, walkables } from './district'
import { contains, inflate } from './rect'

const byId = (id: string) => buildings.find((b) => b.id === id)!

describe('publicSpans', () => {
  it('finds the facade stretches that face the plaza or a street', () => {
    const spans = publicSpans(byId('about'), walkables)
    // south face onto the plaza (x −15…−6), east face onto the main street (z −27…−15)
    expect(spans).toContainEqual({ side: 'S', from: -15, to: -6 })
    expect(spans).toContainEqual({ side: 'E', from: -27, to: -15 })
    expect(spans.some((s) => s.side === 'N' || s.side === 'W')).toBe(false)
  })

  it('gives hidden back-lot buildings no public face', () => {
    expect(publicSpans(byId('lot-w-corner'), walkables).every((s) => s.side === 'E')).toBe(true)
  })
})

describe('buildingParts', () => {
  for (const b of buildings) {
    const parts = buildingParts(b, publicSpans(b, walkables))
    it(`${b.id}: is deterministic`, () => {
      expect(buildingParts(b, publicSpans(b, walkables))).toEqual(parts)
    })
    it(`${b.id}: stays near its footprint, above ground, below the roof clutter line`, () => {
      const zone = inflate(b.rect, 1.6)
      for (const p of parts) {
        expect(contains(zone, p.pos[0], p.pos[2]), `${p.tag} at ${p.pos}`).toBe(true)
        expect(p.pos[1] - p.size[1] / 2).toBeGreaterThanOrEqual(-0.01)
        expect(p.pos[1] + p.size[1] / 2).toBeLessThanOrEqual(b.height + 4)
      }
    })
    it(`${b.id}: never sticks out at body height (nothing to snag the player without a collider)`, () => {
      for (const p of parts) {
        if (p.pos[1] - p.size[1] / 2 >= FLOOR_CLEAR_HEIGHT) continue
        const half = { x: p.size[0] / 2, z: p.size[2] / 2 }
        const out = Math.max(b.rect.x0 - (p.pos[0] - half.x), (p.pos[0] + half.x) - b.rect.x1,
          b.rect.z0 - (p.pos[2] - half.z), (p.pos[2] + half.z) - b.rect.z1)
        expect(out, `${p.tag}`).toBeLessThanOrEqual(0.15)
      }
    })
  }

  it('dresses each landmark with a lit shopfront and a door at its entrance', () => {
    for (const b of buildings.filter((x) => x.door)) {
      const parts = buildingParts(b, publicSpans(b, walkables))
      const door = parts.find((p) => p.tag === 'door')!
      expect(door, b.id).toBeTruthy()
      expect(Math.hypot(door.pos[0] - b.door!.x, door.pos[2] - b.door!.z)).toBeLessThan(0.3)
      expect(parts.some((p) => p.tag === 'shopfront' && p.layer === 'lit')).toBe(true)
    }
  })

  it('gives facades relief: cornices, windows, and some balconies, fire escapes, AC units and shutters across the district', () => {
    const tags = new Set(buildings.flatMap((b) => buildingParts(b, publicSpans(b, walkables)).map((p) => p.tag)))
    for (const t of ['cornice', 'window', 'balcony', 'fire-escape', 'ac', 'shutter', 'awning']) expect(tags, t).toContain(t)
  })
})
