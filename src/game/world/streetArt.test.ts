import { describe, expect, it } from 'vitest'
import { buildingParts, publicSpans } from './buildingKit'
import { buildings, walkables } from './district'
import { atlasLayout } from './signs'
import { muralShapes, muralSpecs } from './streetArt'

describe('murals', () => {
  const murals = muralSpecs()

  it('paints several walls, including the court backdrop and the alley dead end', () => {
    expect(murals.length).toBeGreaterThanOrEqual(4)
    expect(murals.map((m) => m.building)).toEqual(expect.arrayContaining(['lot-n', 'alley-end']))
  })

  it('only paints facades kept free of windows', () => {
    for (const m of murals.filter((x) => x.building)) {
      const b = buildings.find((x) => x.id === m.building)!
      expect(b.mural, m.building).toBe(m.side)
      const parts = buildingParts(b, publicSpans(b, walkables).filter((s) => s.side === m.side))
      expect(parts.some((p) => ['window', 'balcony', 'fire-escape', 'ac', 'shutter'].includes(p.tag)), m.building).toBe(false)
    }
  })

  it('generates a deterministic composition that stays on its canvas', () => {
    const a = muralShapes(murals[0]!)
    expect(muralShapes(murals[0]!)).toEqual(a)
    expect(a.length).toBeGreaterThan(8)
    for (const s of a) for (const [x, y] of s.points) {
      expect(x).toBeGreaterThanOrEqual(-0.05)
      expect(x).toBeLessThanOrEqual(1.05)
      expect(y).toBeGreaterThanOrEqual(-0.05)
      expect(y).toBeLessThanOrEqual(1.05)
    }
  })

  it('gives each wall its own composition', () => {
    expect(JSON.stringify(muralShapes(murals[0]!))).not.toBe(JSON.stringify(muralShapes(murals[1]!)))
  })

  it('paints the DAKAR → BORDEAUX mural on the wall facing the plaza next to Parcours', () => {
    const journey = murals.filter((m) => m.art === 'journey')
    expect(journey).toHaveLength(1)
    expect(journey[0]!.building).toBe('plaza-sw')
  })

  it('adds the personal decals: four GATTA tags (dumpster, shutter, court sign, court floor), the poster, the car rapide, the easel canvas, the wax awning', () => {
    const tags = murals.filter((m) => m.art === 'tag')
    expect(tags).toHaveLength(4)
    for (const t of tags) expect(t.text).toBe('GATTA')
    for (const art of ['poster', 'car', 'canvas', 'wax'] as const) expect(murals.some((m) => m.art === art), art).toBe(true)
  })

  it('fits every mural and decal in the 2048 px atlas, small decals sharp enough for text', () => {
    expect(() => atlasLayout(murals.map((m) => m.pixels), 2048)).not.toThrow()
    for (const m of murals.filter((x) => x.art === 'tag' || x.art === 'poster')) {
      expect(m.pixels[0] / m.size[0], m.id).toBeGreaterThanOrEqual(120)
    }
  })

  it('signs the wall behind the hoop with the GATTA graffiti', () => {
    const wall = murals.find((m) => m.building === 'lot-n')!
    expect(muralShapes(wall).find((s) => s.kind === 'tag')).toMatchObject({ text: 'GATTA' })
  })
})
