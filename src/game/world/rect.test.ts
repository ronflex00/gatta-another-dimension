import { describe, expect, it } from 'vitest'
import { center, contains, inflate, overlaps, rect } from './rect'

describe('rect', () => {
  it('normalises corners', () => {
    expect(rect(5, 2, 1, -3)).toEqual({ x0: 1, z0: -3, x1: 5, z1: 2 })
  })
  it('treats touching edges as not overlapping', () => {
    expect(overlaps(rect(0, 0, 2, 2), rect(2, 0, 4, 2))).toBe(false)
    expect(overlaps(rect(0, 0, 2, 2), rect(1.9, 0, 4, 2))).toBe(true)
  })
  it('contains and inflates', () => {
    expect(contains(rect(0, 0, 2, 2), 1, 1)).toBe(true)
    expect(contains(rect(0, 0, 2, 2), 2.2, 1)).toBe(false)
    expect(contains(inflate(rect(0, 0, 2, 2), 0.3), 2.2, 1)).toBe(true)
    expect(center(rect(0, 0, 2, 4))).toEqual({ x: 1, z: 2 })
  })
})
