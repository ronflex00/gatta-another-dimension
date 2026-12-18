import type { Camera, Object3D } from 'three'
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

/**
 * Switching quality turns floodlights on or off, which changes the number of lights in the scene,
 * so three.js has to build new shader programs for every lit material: a visible hitch. three keeps
 * the programs of each light configuration, so compiling the scene once with the other quality's
 * floodlights (behind the loading screen) makes the later switch reuse them. Returns false, without
 * compiling, while the court's floodlights are not in the scene yet.
 */
export function precompileQualities(
  gl: { compile(scene: Object3D, camera: Camera): unknown },
  scene: Object3D,
  camera: Camera,
  current: Quality,
): boolean {
  const lights = FLOODLIGHTS.map((_, i) => scene.getObjectByName(`court-flood-${i}`))
  if (lights.some((l) => !l)) return false
  const saved = lights.map((l) => l!.visible)
  const keep = activeFloodlights(current === 'high' ? 'low' : 'high')
  lights.forEach((l, i) => (l!.visible = keep.includes(i)))
  try {
    gl.compile(scene, camera)
  } finally {
    lights.forEach((l, i) => (l!.visible = saved[i]!))
  }
  return true
}

/**
 * When to run precompileQualities: once the world is drawn, then again each time new shader programs
 * appear (the avatar and the signs mount a little after the first frames), but only while the automatic
 * drop to low can still happen. A quality chosen by hand changes in the pause menu, where a hitch is hidden.
 */
export function needsPrecompile(s: { drawn: boolean; programs: number; seen: number | null; mode: QualityMode; autoLow: boolean }): boolean {
  if (!s.drawn) return false
  if (s.seen === null) return true
  if (s.programs === s.seen) return false
  return s.mode === 'auto' && !s.autoLow
}
