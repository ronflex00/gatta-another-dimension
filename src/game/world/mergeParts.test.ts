import { Box3, Color, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import type { Part } from './buildingKit'
import { mergeParts } from './mergeParts'

const box = (over: Partial<Part> = {}): Part => ({ tag: 't', layer: 'solid', color: '#ff0000', pos: [0, 0, 0], size: [1, 1, 1], ...over })

describe('mergeParts', () => {
  it('makes one geometry per layer', () => {
    const out = mergeParts([box(), box({ layer: 'lit' }), box({ pos: [3, 0, 0] })])
    expect([...out.keys()].sort()).toEqual(['lit', 'solid'])
    expect(out.get('solid')!.getAttribute('position').count).toBe(48)
    expect(out.get('lit')!.getAttribute('position').count).toBe(24)
  })

  it('places and sizes each part', () => {
    const g = mergeParts([box({ pos: [2, 1, -3], size: [4, 2, 0.5] })]).get('solid')!
    g.computeBoundingBox()
    expect(g.boundingBox!.equals(new Box3(new Vector3(0, 0, -3.25), new Vector3(4, 2, -2.75)))).toBe(true)
  })

  it('rotates parts', () => {
    const g = mergeParts([box({ size: [4, 0.1, 0.1], rot: [0, 0, Math.PI / 2] })]).get('solid')!
    g.computeBoundingBox()
    expect(g.boundingBox!.max.y).toBeCloseTo(2)
    expect(g.boundingBox!.max.x).toBeCloseTo(0.05)
  })

  it('stores each part colour per vertex (linear working space)', () => {
    const g = mergeParts([box({ color: '#3366cc' })]).get('solid')!
    const c = g.getAttribute('color')
    const want = new Color('#3366cc')
    expect(c.getX(5)).toBeCloseTo(want.r)
    expect(c.getY(5)).toBeCloseTo(want.g)
    expect(c.getZ(5)).toBeCloseTo(want.b)
  })

  it('supports cylinders and keeps a valid index', () => {
    const g = mergeParts([box(), box({ shape: 'cyl', pos: [5, 0, 0] })]).get('solid')!
    const idx = g.getIndex()!
    const n = g.getAttribute('position').count
    for (let i = 0; i < idx.count; i++) expect(idx.getX(i)).toBeLessThan(n)
    expect(g.getAttribute('normal').count).toBe(n)
  })

  it('supports faceted balls (foliage) that fit their size box', () => {
    const g = mergeParts([box({ shape: 'ball', pos: [0, 3, 0], size: [2, 1.5, 2] })]).get('solid')!
    g.computeBoundingBox()
    expect(g.boundingBox!.max.y).toBeCloseTo(3.75)
    expect(g.boundingBox!.max.x).toBeLessThanOrEqual(1 + 1e-6)
    const idx = g.getIndex()!
    for (let i = 0; i < idx.count; i++) expect(idx.getX(i)).toBeLessThan(g.getAttribute('position').count)
  })
})
