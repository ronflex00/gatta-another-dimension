import { describe, expect, it } from 'vitest'
import { impactGain, playSfx } from './sfx'

describe('sfx', () => {
  it('scales impact sounds with the impact speed, within bounds', () => {
    expect(impactGain(0)).toBe(0)
    expect(impactGain(2)).toBeGreaterThan(impactGain(1))
    expect(impactGain(100)).toBeLessThanOrEqual(1)
  })

  it('stays silent (no throw) where Web Audio is missing, as in tests', () => {
    expect(() => playSfx('rim', 4)).not.toThrow()
    expect(() => playSfx('crowd')).not.toThrow()
  })
})
