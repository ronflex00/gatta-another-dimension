import { describe, expect, it } from 'vitest'
import { FLOODLIGHTS } from '../world/court'
import { FpsWatch, QUALITY, activeFloodlights, effectiveQuality, loadQualityMode, saveQualityMode, QUALITY_KEY } from './quality'

const memory = () => {
  const m = new Map<string, string>()
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), raw: m }
}
const feed = (w: FpsWatch, fps: number, seconds: number) => {
  let dropped = false
  for (let t = 0; t < seconds; t += 1 / fps) if (w.push(1 / fps)) dropped = true
  return dropped
}

describe('quality setting', () => {
  it('auto follows the fps watch, high and low are fixed', () => {
    expect(effectiveQuality('auto', false)).toBe('high')
    expect(effectiveQuality('auto', true)).toBe('low')
    expect(effectiveQuality('high', true)).toBe('high')
    expect(effectiveQuality('low', false)).toBe('low')
  })

  it('keeps all floodlights in high and only two (opposite corners) in low', () => {
    expect(activeFloodlights('high')).toEqual(FLOODLIGHTS.map((_, i) => i))
    const low = activeFloodlights('low')
    expect(low).toHaveLength(2)
    const [a, b] = low.map((i) => FLOODLIGHTS[i]!.pos)
    expect(Math.sign(a![0])).not.toBe(Math.sign(b![0]))
    expect(Math.sign(a![2] + 73)).not.toBe(Math.sign(b![2] + 73))
  })

  it('uses smaller shadows in low', () => {
    expect(QUALITY.low.shadowMap).toBeLessThan(QUALITY.high.shadowMap)
    expect(QUALITY.low.floodBoost).toBeGreaterThan(1)
  })

  it('persists the chosen mode and defaults to auto', () => {
    const st = memory()
    expect(loadQualityMode(st)).toBe('auto')
    saveQualityMode(st, 'low')
    expect(st.raw.get(QUALITY_KEY)).toBe('low')
    expect(loadQualityMode(st)).toBe('low')
    st.raw.set(QUALITY_KEY, 'ultra')
    expect(loadQualityMode(st)).toBe('auto')
  })
})

describe('FpsWatch (auto quality)', () => {
  it('drops to low after a few seconds under ~50 fps', () => {
    const w = new FpsWatch()
    expect(feed(w, 60, 4)).toBe(false)
    expect(feed(w, 40, 1.5)).toBe(false)
    expect(feed(w, 40, 3)).toBe(true)
  })

  it('ignores a short hitch and the loading warm-up', () => {
    const w = new FpsWatch()
    expect(feed(w, 20, 1.5)).toBe(false) // warm-up
    expect(feed(w, 60, 3)).toBe(false)
    expect(feed(w, 30, 1)).toBe(false)
    expect(feed(w, 60, 3)).toBe(false)
  })

  it('ignores frames from a hidden tab', () => {
    const w = new FpsWatch()
    feed(w, 60, 3)
    for (let i = 0; i < 6; i++) expect(w.push(2)).toBe(false)
  })

  it('fires only once', () => {
    const w = new FpsWatch()
    feed(w, 60, 3)
    expect(feed(w, 30, 5)).toBe(true)
    expect(feed(w, 30, 5)).toBe(false)
  })
})
