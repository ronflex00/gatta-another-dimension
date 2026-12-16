import { describe, expect, it } from 'vitest'
import { colors } from '../../design/tokens'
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

  it('adds the personal decals: four wordless pieces (dumpster, shutter, court sign, court floor), the poster, the car rapide, the easel canvas, the wax awning', () => {
    const pieces = murals.filter((m) => m.art === 'glyph')
    expect(pieces.map((m) => m.glyph).sort()).toEqual(['chevrons', 'emblem', 'face', 'figure'])
    for (const t of pieces) expect(t.text).toBeUndefined()
    for (const art of ['poster', 'car', 'canvas', 'wax'] as const) expect(murals.some((m) => m.art === art), art).toBe(true)
  })

  it('fits every mural and decal in the 2048 px atlas, small decals sharp enough for text', () => {
    expect(() => atlasLayout(murals.map((m) => m.pixels), 2048)).not.toThrow()
    for (const m of murals.filter((x) => x.art === 'poster')) {
      expect(m.pixels[0] / m.size[0], m.id).toBeGreaterThanOrEqual(120)
    }
  })

  it('paints one big abstract character (eyes, grin), at the alley’s dead end, without words', () => {
    expect(murals.filter((m) => m.motif === 'character').map((m) => m.building)).toEqual(['alley-end'])
    const wall = murals.find((m) => m.building === 'alley-end')!
    const shapes = muralShapes(wall)
    expect(shapes.some((s) => s.kind === 'tag')).toBe(false)
    expect(shapes.filter((s) => s.kind === 'circle' && s.color === colors.cream).length).toBeGreaterThanOrEqual(2)
  })
})
