import { describe, expect, it } from 'vitest'
import { BLINK, eyeOpenness } from './blink'

describe('eyeOpenness', () => {
  it('keeps the eyes open most of the time', () => {
    let open = 0
    const n = 2000
    for (let i = 0; i < n; i++) if (eyeOpenness((i / n) * 20) === 1) open++
    expect(open / n).toBeGreaterThan(0.9)
  })

  it('closes the eyes almost fully in the middle of a blink', () => {
    expect(eyeOpenness(BLINK.period + BLINK.duration / 2)).toBeLessThan(0.2)
  })

  it('never inverts or collapses the eye', () => {
    for (let t = 0; t < 20; t += 0.01) {
      const v = eyeOpenness(t)
      expect(v).toBeGreaterThanOrEqual(BLINK.closed)
      expect(v).toBeLessThanOrEqual(1)
    }
  })
})
