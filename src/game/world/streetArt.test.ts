import { describe, expect, it } from 'vitest'
import { buildingParts, publicSpans } from './buildingKit'
import { buildings, walkables } from './district'
import { muralShapes, muralSpecs } from './streetArt'

describe('murals', () => {
  const murals = muralSpecs()

  it('paints several walls, including the court backdrop and the alley dead end', () => {
    expect(murals.length).toBeGreaterThanOrEqual(4)
    expect(murals.map((m) => m.building)).toEqual(expect.arrayContaining(['lot-n', 'alley-end']))
  })

  it('only paints facades kept free of windows', () => {
    for (const m of murals) {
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
})
