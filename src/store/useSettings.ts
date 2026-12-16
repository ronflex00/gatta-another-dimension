import { create } from 'zustand'
import { effectiveQuality, loadQualityMode, saveQualityMode, type Quality, type QualityMode } from '../game/render/quality'

export const MUTE_KEY = 'gatta.audio.muted.v1'
export const MOTION_KEY = 'gatta.motion.reduced.v1'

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

interface Settings {
  qualityMode: QualityMode
  /** Set once by the fps watch while in auto. */
  autoLow: boolean
  muted: boolean
  /** « Réduire les animations »: same effect as prefers-reduced-motion. */
  reduceMotion: boolean
  quality: () => Quality
  setQualityMode: (m: QualityMode) => void
  setAutoLow: () => void
  toggleMute: () => void
  setReduceMotion: (on: boolean) => void
}

export const useSettings = create<Settings>()((set, get) => ({
  qualityMode: (() => { const s = storage(); return s ? loadQualityMode(s) : 'auto' })(),
  autoLow: false,
  muted: loadFlag(MUTE_KEY),
  reduceMotion: loadFlag(MOTION_KEY),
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
}))
