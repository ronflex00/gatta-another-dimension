import { describe, expect, it } from 'vitest'
import { FLOOR_TOP } from './court'
import { createSurface, groundSurfaceAt } from './surface'
import type { Part } from './buildingKit'

const box = (pos: Part['pos'], size: Part['size'], rot?: Part['rot']): Part => ({ tag: 't', layer: 'solid', color: '#000', pos, size, rot })

describe('visible ground surface', () => {
  it('returns the highest flat top under a point, 0 where nothing is drawn', () => {
    const at = createSurface([box([0, -0.045, 0], [10, 0.11, 10]), box([0, 0.025, 0], [1, 0.01, 1])])
    expect(at(3, 3)).toBeCloseTo(0.01, 6)
    expect(at(0.2, -0.3)).toBeCloseTo(0.03, 6)
    expect(at(50, 50)).toBe(0)
  })

  it('follows a box turned about the vertical and an elliptic disc', () => {
    const turned = createSurface([box([0, 0.015, 0], [4, 0.01, 0.2], [0, Math.PI / 2, 0])])
    expect(turned(0, 1.5)).toBeCloseTo(0.02, 6) // the long side now runs along z
    expect(turned(1.5, 0)).toBe(0)
    const disc = createSurface([{ tag: 'd', layer: 'solid', color: '#000', shape: 'cyl', pos: [0, 0.03, 0], size: [2, 0.01, 1] }])
    expect(disc(0.9, 0)).toBeCloseTo(0.035, 6)
    expect(disc(0, 0.6)).toBe(0) // outside the 0.5 m radius along z
  })

  it('ignores what is not floor: walls, posts, anything standing higher than a step', () => {
    const at = createSurface([box([0, 1.5, 0], [1, 3, 1])])
    expect(at(0, 0)).toBe(0)
  })

  it('knows the district: plaza paving, the yellow emblem, the court, a sidewalk', () => {
    expect(groundSurfaceAt(5, 4)).toBeCloseTo(0.01, 3) // plaza paving
    expect(groundSurfaceAt(0, -2)).toBeCloseTo(0.035, 3) // the yellow disc in the middle of the emblem
    expect(groundSurfaceAt(5, -70)).toBeCloseTo(FLOOR_TOP, 3) // the court floor
  })
})
