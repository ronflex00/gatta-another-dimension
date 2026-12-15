import { FLOODLIGHTS } from '../world/court'

/**
 * Render quality: 'high' (4 court floodlights, 2048² sun shadow) or 'low' (2 floodlights on
 * opposite corners, a little brighter, 1024² shadow). 'auto' starts high and drops to low once if
 * the frame rate stays under QUALITY.autoFps for QUALITY.autoSeconds.
 */
export type QualityMode = 'auto' | 'high' | 'low'
export type Quality = 'high' | 'low'

export const QUALITY = {
  high: { shadowMap: 2048, floodBoost: 1 },
  low: { shadowMap: 1024, floodBoost: 1.5 },
  autoFps: 50,
  autoSeconds: 3,
  warmup: 2,
} as const

export const QUALITY_KEY = 'gatta.quality.v1'
const MODES: readonly QualityMode[] = ['auto', 'high', 'low']

export const effectiveQuality = (mode: QualityMode, autoLow: boolean): Quality =>
  mode === 'auto' ? (autoLow ? 'low' : 'high') : mode

/** Floodlight indices to keep: all, or the two on opposite corners (they light the whole court). */
export function activeFloodlights(q: Quality): number[] {
  if (q === 'high') return FLOODLIGHTS.map((_, i) => i)
  const first = FLOODLIGHTS[0]!.pos
  const opposite = FLOODLIGHTS.findIndex((f) => Math.sign(f.pos[0]) !== Math.sign(first[0]) && Math.sign(f.pos[2] - first[2]) !== 0)
  return [0, opposite]
}

type Store = Pick<Storage, 'getItem' | 'setItem'>

export function loadQualityMode(store: Store): QualityMode {
  try {
    const v = store.getItem(QUALITY_KEY)
    return MODES.includes(v as QualityMode) ? (v as QualityMode) : 'auto'
  } catch {
    return 'auto'
  }
}

export function saveQualityMode(store: Store, mode: QualityMode): void {
  try {
    store.setItem(QUALITY_KEY, mode)
  } catch {
    // storage refused: the choice lasts for the session
  }
}

/**
 * Counts whole seconds of rendering; after `autoSeconds` consecutive seconds under `autoFps`
 * it reports once that the quality should drop. Skips the warm-up and hidden-tab frames.
 */
export class FpsWatch {
  private elapsed = 0
  private frames = 0
  private time = 0
  private slow = 0
  private fired = false

  push(dt: number): boolean {
    if (this.fired || dt <= 0 || dt > 0.5) return false
    this.elapsed += dt
    if (this.elapsed < QUALITY.warmup) return false
    this.frames++
    this.time += dt
    if (this.time < 1) return false
    const fps = this.frames / this.time
    this.frames = 0
    this.time = 0
    this.slow = fps < QUALITY.autoFps ? this.slow + 1 : 0
    if (this.slow >= QUALITY.autoSeconds) {
      this.fired = true
      return true
    }
    return false
  }
}
