import { Box3, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { atlasQuads } from './atlasQuads'

describe('atlasQuads', () => {
  it('builds one textured quad per item, merged', () => {
    const g = atlasQuads([
      { pos: [0, 2, 0], size: [4, 1], rotY: 0, slot: { x: 0, y: 0, w: 512, h: 128 } },
      { pos: [5, 2, 0], size: [1, 2], rotY: Math.PI / 2, slot: { x: 512, y: 0, w: 128, h: 256 } },
    ], 1024)
    expect(g.getAttribute('position').count).toBe(8)
    expect(g.getIndex()!.count).toBe(12)
  })

  it('places and orients each quad (rotY turns it to face east)', () => {
    const g = atlasQuads([{ pos: [5, 2, 0], size: [1, 2], rotY: Math.PI / 2, slot: { x: 0, y: 0, w: 10, h: 10 } }], 64)
    g.computeBoundingBox()
    const b = g.boundingBox!
    expect(b.min.x).toBeCloseTo(5)
    expect(b.max.x).toBeCloseTo(5)
    expect(new Box3(new Vector3(5, 1, -0.5), new Vector3(5, 3, 0.5)).containsBox(b)).toBe(true)
    const n = g.getAttribute('normal')
    expect(n.getX(0)).toBeCloseTo(1)
  })

  it('leans a quad back by its tilt: top edge towards the wall, normal towards the sky', () => {
    // facing +z, tilted 90°: a flat quad lying on the ground, its top edge pointing to −z
    const g = atlasQuads([{ pos: [0, 1, 0], size: [2, 1], rotY: 0, tilt: Math.PI / 2, slot: { x: 0, y: 0, w: 8, h: 8 } }], 64)
    g.computeBoundingBox()
    const b = g.boundingBox!
    expect(b.min.y).toBeCloseTo(1)
    expect(b.max.y).toBeCloseTo(1)
    expect(b.min.z).toBeCloseTo(-0.5)
    expect(b.max.z).toBeCloseTo(0.5)
    const pos = g.getAttribute('position')
    const n = g.getAttribute('normal')
    expect(n.getY(0)).toBeCloseTo(1)
    // corner 2 is the top-right corner: it lies on the −z side
    expect(pos.getZ(2)).toBeCloseTo(-0.5)
  })

  it('maps each quad onto its atlas slot (canvas y down, texture flipped)', () => {
    const g = atlasQuads([{ pos: [0, 0, 0], size: [1, 1], rotY: 0, slot: { x: 256, y: 0, w: 256, h: 512 } }], 1024)
    const uv = g.getAttribute('uv')
    const us = [0, 1, 2, 3].map((i) => uv.getX(i))
    const vs = [0, 1, 2, 3].map((i) => uv.getY(i))
    expect(Math.min(...us)).toBeCloseTo(0.25)
    expect(Math.max(...us)).toBeCloseTo(0.5)
    expect(Math.min(...vs)).toBeCloseTo(0.5)
    expect(Math.max(...vs)).toBeCloseTo(1)
  })

  it('carries a per-vertex flicker seed when asked', () => {
    const g = atlasQuads([{ pos: [0, 0, 0], size: [1, 1], rotY: 0, slot: { x: 0, y: 0, w: 8, h: 8 }, flicker: 3 }], 64)
    expect(g.getAttribute('aFlicker').getX(2)).toBe(3)
  })
})
