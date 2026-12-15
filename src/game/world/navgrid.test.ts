import { describe, expect, it } from 'vitest'
import { floodFill } from './navgrid'

const bounds = { x0: 0, z0: 0, x1: 10, z1: 10 }

describe('floodFill', () => {
  it('fills an open area and reports reaching the border', () => {
    const r = floodFill({ x: 5, z: 5 }, bounds, 1, () => false)
    expect(r.reaches(1, 1)).toBe(true)
    expect(r.touchesBorder).toBe(true)
  })

  it('stops at walls: a closed box keeps the fill inside', () => {
    const wall = (x: number, z: number) => x < 2 || x > 8 || z < 2 || z > 8
    const r = floodFill({ x: 5, z: 5 }, bounds, 0.5, wall)
    expect(r.reaches(7, 7)).toBe(true)
    expect(r.reaches(1, 1)).toBe(false)
    expect(r.touchesBorder).toBe(false)
  })

  it('does not cross a wall with no gap', () => {
    const wall = (x: number) => x > 4.6 && x < 5.4
    const r = floodFill({ x: 2, z: 5 }, bounds, 0.25, wall)
    expect(r.reaches(8, 5)).toBe(false)
  })

  it('finds its way through a gap', () => {
    const wall = (x: number, z: number) => x > 4.6 && x < 5.4 && !(z > 8 && z < 9.5)
    const r = floodFill({ x: 2, z: 5 }, bounds, 0.25, wall)
    expect(r.reaches(8, 5)).toBe(true)
  })

  it('cannot start inside a wall', () => {
    const r = floodFill({ x: 5, z: 5 }, bounds, 1, () => true)
    expect(r.count).toBe(0)
  })
})
