import { create } from 'zustand'

/** Frames drawn with the whole scene mounted before the world is shown (the first ones compile shaders). */
export const READY_FRAMES = 3
/** Share of the bar taken by the downloads (code chunks and avatar), measured in bytes. */
const DOWNLOADS = 0.9

interface Download {
  loaded: number
  total: number
}

interface LoadingState {
  /** downloads by id ('code:<file>', 'avatar'): bytes received out of the known size */
  downloads: Record<string, Download>
  /** highest share of the downloads reached: a download that restarts does not move the bar back */
  downloadsPeak: number
  /** Rapier is initialised and the physics world is mounted */
  physics: boolean
  /** the avatar model loaded, or failed and the fallback took its place */
  avatarSettled: boolean
  /** frames drawn with the physics world and the avatar in place (up to READY_FRAMES) */
  frames: number
  report: (id: string, loaded: number, total: number) => void
  settleAvatar: () => void
  setPhysics: (on: boolean) => void
  frame: () => void
}

function downloadsShare(downloads: Record<string, Download>): number {
  let loaded = 0
  let total = 0
  for (const d of Object.values(downloads)) {
    if (d.total <= 0) continue
    loaded += Math.min(d.loaded, d.total)
    total += d.total
  }
  return total > 0 ? loaded / total : 0
}

/** What the loading screen measures while the 3D world gets ready. */
export const useLoading = create<LoadingState>((set) => ({
  downloads: {},
  downloadsPeak: 0,
  physics: false,
  avatarSettled: false,
  frames: 0,
  report: (id, loaded, total) => set((s) => {
    const downloads = { ...s.downloads, [id]: { loaded, total } }
    return { downloads, downloadsPeak: Math.max(s.downloadsPeak, downloadsShare(downloads)) }
  }),
  settleAvatar: () => set((s) => {
    const a = s.downloads.avatar
    const downloads = a ? { ...s.downloads, avatar: { loaded: a.total, total: a.total } } : s.downloads
    return { avatarSettled: true, downloads, downloadsPeak: Math.max(s.downloadsPeak, downloadsShare(downloads)) }
  }),
  setPhysics: (on) => set(on ? { physics: true } : { physics: false, frames: 0 }),
  frame: () => set((s) => (s.physics && s.avatarSettled && s.frames < READY_FRAMES ? { frames: s.frames + 1 } : s)),
}))

type Snapshot = Pick<LoadingState, 'downloads' | 'downloadsPeak' | 'physics' | 'avatarSettled' | 'frames'>

/** Everything is loaded and drawn: the world can be shown. */
export const worldReady = (s: Snapshot) => s.physics && s.avatarSettled && s.frames >= READY_FRAMES

/** 0…1: bytes received (90 %), then the physics (5 %) and the first frames (5 %). */
export function loadingProgress(s: Snapshot): number {
  if (worldReady(s)) return 1
  const p = DOWNLOADS * s.downloadsPeak + (s.physics ? 0.05 : 0) + 0.05 * Math.min(1, s.frames / READY_FRAMES)
  return Math.min(p, 0.99)
}

/** The step being waited for, as shown under the bar. */
export function loadingStep(s: Snapshot): string {
  const code = Object.entries(s.downloads).filter(([id]) => id.startsWith('code:'))
  if (code.length === 0 || code.some(([, d]) => d.total <= 0 || d.loaded < d.total)) return 'Code du quartier'
  if (!s.avatarSettled) return 'Avatar'
  if (!s.physics) return 'Physique'
  return 'Premières images'
}

/**
 * The loading screen waits for the avatar: settled once its load succeeds, fails (the fallback avatar is
 * shown), or takes longer than `limit` ms (a stalled request), so it never waits forever.
 */
export function settleAvatarBy(load: Promise<unknown>, limit: number): Promise<void> {
  const settle = () => useLoading.getState().settleAvatar()
  return Promise.race([load.then(settle, settle), new Promise<void>((resolve) => setTimeout(() => { settle(); resolve() }, limit))])
}
