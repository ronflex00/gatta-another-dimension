import { describe, expect, it } from 'vitest'
import { createRng } from './rng'

describe('createRng', () => {
  it('is deterministic for a seed', () => {
    const a = createRng(42)
    const b = createRng(42)
    for (let i = 0; i < 20; i++) expect(a.next()).toBe(b.next())
  })

  it('gives different streams for different seeds', () => {
    expect(createRng(1).next()).not.toBe(createRng(2).next())
  })

  it('stays in [0, 1) and its helpers stay in range', () => {
    const r = createRng(7)
    for (let i = 0; i < 1000; i++) {
      const v = r.next()
      expect(v).toBeGreaterThanOrEqual(0)
      expect(v).toBeLessThan(1)
      const f = r.range(-2, 3)
      expect(f).toBeGreaterThanOrEqual(-2)
      expect(f).toBeLessThan(3)
      const n = r.int(1, 4)
      expect(Number.isInteger(n) && n >= 1 && n <= 4).toBe(true)
    }
    expect(['a', 'b']).toContain(r.pick(['a', 'b']))
  })
})
