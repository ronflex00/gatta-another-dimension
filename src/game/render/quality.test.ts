import { describe, expect, it, vi } from 'vitest'
import { PerspectiveCamera, Scene, SpotLight } from 'three'
import { FLOODLIGHTS } from '../world/court'
import { FpsWatch, QUALITY, activeFloodlights, needsPrecompile, precompileQualities, effectiveQuality, loadQualityMode, saveQualityMode, QUALITY_KEY } from './quality'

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

describe('precompileQualities', () => {
  /** A scene with the four floodlights, as Court names them. */
  function sceneWithFloodlights(visible: boolean[]) {
    const scene = new Scene()
    FLOODLIGHTS.forEach((_, i) => {
      const l = new SpotLight()
      l.name = `court-flood-${i}`
      l.visible = visible[i]!
      scene.add(l)
    })
    return scene
  }
  const lit = (scene: Scene) => FLOODLIGHTS.map((_, i) => scene.getObjectByName(`court-flood-${i}`)!.visible)

  it('compiles the scene once with the other quality’s floodlights, then puts them back', () => {
    const scene = sceneWithFloodlights([true, true, true, true])
    const seen: boolean[][] = []
    const done = precompileQualities({ compile: (s) => { seen.push(lit(s as Scene)) } }, scene, new PerspectiveCamera(), 'high')
    expect(done).toBe(true)
    const low = activeFloodlights('low')
    expect(seen).toEqual([FLOODLIGHTS.map((_, i) => low.includes(i))])
    expect(lit(scene)).toEqual([true, true, true, true])
  })

  it('does the same from low quality, for the high one', () => {
    const low = activeFloodlights('low')
    const scene = sceneWithFloodlights(FLOODLIGHTS.map((_, i) => low.includes(i)))
    const seen: boolean[][] = []
    precompileQualities({ compile: (s) => { seen.push(lit(s as Scene)) } }, scene, new PerspectiveCamera(), 'low')
    expect(seen).toEqual([[true, true, true, true]])
    expect(lit(scene)).toEqual(FLOODLIGHTS.map((_, i) => low.includes(i)))
  })

  it('does nothing before the court is in the scene', () => {
    const compile = vi.fn()
    expect(precompileQualities({ compile }, new Scene(), new PerspectiveCamera(), 'high')).toBe(false)
    expect(compile).not.toHaveBeenCalled()
  })
})

describe('needsPrecompile', () => {
  const base = { drawn: true, programs: 40, seen: 40 as number | null, mode: 'auto' as const, autoLow: false }

  it('waits for the first frame of the world, then compiles once', () => {
    expect(needsPrecompile({ ...base, drawn: false, seen: null })).toBe(false)
    expect(needsPrecompile({ ...base, seen: null })).toBe(true)
    expect(needsPrecompile(base)).toBe(false)
  })

  it('compiles again when new materials showed up (the avatar, the signs) while auto can still drop to low', () => {
    expect(needsPrecompile({ ...base, programs: 53 })).toBe(true)
  })

  it('stops once auto has dropped to low, or when the quality is chosen by hand', () => {
    expect(needsPrecompile({ ...base, programs: 53, autoLow: true })).toBe(false)
    expect(needsPrecompile({ ...base, programs: 53, mode: 'high' })).toBe(false)
    expect(needsPrecompile({ ...base, programs: 53, mode: 'low' })).toBe(false)
  })
})
