import { create } from 'zustand'
import { effectiveQuality, loadQualityMode, saveQualityMode, type Quality, type QualityMode } from '../game/render/quality'

export const MUTE_KEY = 'gatta.audio.muted.v1'
export const MOTION_KEY = 'gatta.motion.reduced.v1'
export const VOLUME_KEY = 'gatta.audio.volume.v1'
export const LOOK_KEY = 'gatta.look.v1'

/** Defaults of the options screen (quality 'auto', sound on and full motion are the other defaults). */
export const DEFAULTS = { masterVolume: 1, sfxVolume: 1, musicVolume: 0.7, sensitivity: 1, invertY: false } as const
export const SENSITIVITY_RANGE = [0.25, 2] as const

const clamp = (v: number, min: number, max: number) => (Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : min)

const storage = (): Storage | null => {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

function loadFlag(key: string): boolean {
  try {
    return storage()?.getItem(key) === '1'
  } catch {
    return false
  }
}

function saveFlag(key: string, on: boolean) {
  try {
    storage()?.setItem(key, on ? '1' : '0')
  } catch {
    // session only
  }
}

/** A stored JSON object, or {} when missing, refused or corrupt. */
export function loadJson(key: string): Record<string, unknown> {
  try {
    const v: unknown = JSON.parse(storage()?.getItem(key) ?? '{}')
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {}
  } catch {
    return {}
  }
}

function saveJson(key: string, value: object) {
  try {
    storage()?.setItem(key, JSON.stringify(value))
  } catch {
    // session only
  }
}

const num = (o: Record<string, unknown>, k: string, def: number, min: number, max: number) =>
  typeof o[k] === 'number' ? clamp(o[k], min, max) : def

function loadOptions() {
  const vol = loadJson(VOLUME_KEY)
  const look = loadJson(LOOK_KEY)
  return {
    masterVolume: num(vol, 'master', DEFAULTS.masterVolume, 0, 1),
    sfxVolume: num(vol, 'sfx', DEFAULTS.sfxVolume, 0, 1),
    musicVolume: num(vol, 'music', DEFAULTS.musicVolume, 0, 1),
    sensitivity: num(look, 'sensitivity', DEFAULTS.sensitivity, ...SENSITIVITY_RANGE),
    invertY: look.invertY === true,
  }
}

interface Settings {
  qualityMode: QualityMode
  /** Set once by the fps watch while in auto. */
  autoLow: boolean
  muted: boolean
  /** « Réduire les animations »: same effect as prefers-reduced-motion. */
  reduceMotion: boolean
  masterVolume: number
  sfxVolume: number
  musicVolume: number
  /** Mouse look multiplier (1 = the tuned default). */
  sensitivity: number
  invertY: boolean
  quality: () => Quality
  setQualityMode: (m: QualityMode) => void
  setAutoLow: () => void
  toggleMute: () => void
  setReduceMotion: (on: boolean) => void
  setVolume: (kind: 'master' | 'sfx' | 'music', v: number) => void
  setSensitivity: (v: number) => void
  setInvertY: (on: boolean) => void
  /** Every option back to its default (and stored). */
  resetAll: () => void
}

export const useSettings = create<Settings>()((set, get) => ({
  qualityMode: (() => { const s = storage(); return s ? loadQualityMode(s) : 'auto' })(),
  autoLow: false,
  muted: loadFlag(MUTE_KEY),
  reduceMotion: loadFlag(MOTION_KEY),
  ...loadOptions(),
  quality: () => effectiveQuality(get().qualityMode, get().autoLow),
  setQualityMode: (m) => {
    const s = storage()
    if (s) saveQualityMode(s, m)
    set({ qualityMode: m, autoLow: false })
  },
  setAutoLow: () => set({ autoLow: true }),
  toggleMute: () => {
    const muted = !get().muted
    saveFlag(MUTE_KEY, muted)
    set({ muted })
  },
  setReduceMotion: (on) => {
    saveFlag(MOTION_KEY, on)
    set({ reduceMotion: on })
  },
  setVolume: (kind, v) => {
    const key = kind === 'master' ? 'masterVolume' : kind === 'sfx' ? 'sfxVolume' : 'musicVolume'
    set({ [key]: clamp(v, 0, 1) })
    saveJson(VOLUME_KEY, { master: get().masterVolume, sfx: get().sfxVolume, music: get().musicVolume })
  },
  setSensitivity: (v) => {
    set({ sensitivity: clamp(v, ...SENSITIVITY_RANGE) })
    saveJson(LOOK_KEY, { sensitivity: get().sensitivity, invertY: get().invertY })
  },
  setInvertY: (on) => {
    set({ invertY: on })
    saveJson(LOOK_KEY, { sensitivity: get().sensitivity, invertY: on })
  },
  resetAll: () => {
    const st = get()
    st.setQualityMode('auto')
    st.setReduceMotion(false)
    if (st.muted) st.toggleMute()
    st.setVolume('master', DEFAULTS.masterVolume)
    st.setVolume('sfx', DEFAULTS.sfxVolume)
    st.setVolume('music', DEFAULTS.musicVolume)
    st.setInvertY(DEFAULTS.invertY)
    st.setSensitivity(DEFAULTS.sensitivity)
  },
}))
