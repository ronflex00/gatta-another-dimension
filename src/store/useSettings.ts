import { create } from 'zustand'
import { effectiveQuality, loadQualityMode, saveQualityMode, type Quality, type QualityMode } from '../game/render/quality'

export const MUTE_KEY = 'gatta.audio.muted.v1'

const storage = (): Storage | null => {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

function loadMuted(): boolean {
  try {
    return storage()?.getItem(MUTE_KEY) === '1'
  } catch {
    return false
  }
}

interface Settings {
  qualityMode: QualityMode
  /** Set once by the fps watch while in auto. */
  autoLow: boolean
  muted: boolean
  quality: () => Quality
  setQualityMode: (m: QualityMode) => void
  setAutoLow: () => void
  toggleMute: () => void
}

export const useSettings = create<Settings>()((set, get) => ({
  qualityMode: (() => { const s = storage(); return s ? loadQualityMode(s) : 'auto' })(),
  autoLow: false,
  muted: loadMuted(),
  quality: () => effectiveQuality(get().qualityMode, get().autoLow),
  setQualityMode: (m) => {
    const s = storage()
    if (s) saveQualityMode(s, m)
    set({ qualityMode: m, autoLow: false })
  },
  setAutoLow: () => set({ autoLow: true }),
  toggleMute: () => {
    const muted = !get().muted
    try {
      storage()?.setItem(MUTE_KEY, muted ? '1' : '0')
    } catch {
      // session only
    }
    set({ muted })
  },
}))
