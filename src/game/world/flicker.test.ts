import { describe, expect, it } from 'vitest'
import { neonLevel } from './flicker'

const sample = (seed: number) => Array.from({ length: 4000 }, (_, i) => neonLevel(i * 0.01, seed))

describe('neonLevel', () => {
  it('keeps a steady sign fully lit', () => {
    expect(sample(0).every((v) => v === 1)).toBe(true)
  })

  it('makes a failing tube stutter now and then, but stay mostly on', () => {
    const v = sample(3.7)
    const on = v.filter((x) => x === 1).length / v.length
    expect(on).toBeGreaterThan(0.75)
    expect(on).toBeLessThan(1)
    expect(Math.min(...v)).toBeGreaterThanOrEqual(0.2)
  })

  it('does not make every failing sign stutter in sync', () => {
    expect(sample(3.7)).not.toEqual(sample(6.1))
  })
})
