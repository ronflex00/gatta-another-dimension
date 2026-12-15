import { create } from 'zustand'
import type { SectionId } from '../data/portfolio'
import type { InteractId } from '../game/interaction/zones'

/**
 * App flow as explicit phases:
 * intro → explore ⇄ paused, explore ⇄ overlay, explore ⇄ minigame (5 SHOTS at the ball).
 * Recruiter mode is reachable from anywhere and returns to the intro, or to a paused world.
 */
export type Phase = 'intro' | 'explore' | 'paused' | 'overlay' | 'recruiter' | 'minigame'

interface GameState {
  phase: Phase
  overlay: SectionId | null
  nearby: InteractId | null
  /** Short HUD message. */
  note: string | null
  /** The 3D world stays mounted from the first start until back-to-intro. */
  worldLoaded: boolean
  recruiterReturn: 'intro' | 'paused'
  start: () => void
  pause: () => void
  resume: () => void
  openOverlay: (id: SectionId) => void
  closeOverlay: () => void
  openRecruiter: () => void
  exitRecruiter: () => void
  toIntro: () => void
  setNearby: (id: InteractId | null) => void
  /** E key: open the nearby section, or start the mini-game at the ball. */
  interact: () => void
  /** Escape / "Retour en ville" in the mini-game. */
  exitMinigame: () => void
  clearNote: () => void
}

export const useGameStore = create<GameState>()((set, get) => ({
  phase: 'intro',
  overlay: null,
  nearby: null,
  note: null,
  worldLoaded: false,
  recruiterReturn: 'intro',
  start: () => set({ phase: 'explore', overlay: null, worldLoaded: true }),
  pause: () => {
    if (get().phase === 'explore') set({ phase: 'paused' })
  },
  resume: () => {
    if (get().phase === 'paused') set({ phase: 'explore' })
  },
  openOverlay: (id) => {
    if (get().phase === 'explore') set({ phase: 'overlay', overlay: id })
  },
  closeOverlay: () => {
    if (get().phase === 'overlay') set({ phase: 'explore', overlay: null })
  },
  openRecruiter: () => {
    if (get().phase === 'recruiter') return
    set({ phase: 'recruiter', overlay: null, recruiterReturn: get().worldLoaded ? 'paused' : 'intro' })
  },
  exitRecruiter: () => {
    if (get().phase === 'recruiter') set({ phase: get().recruiterReturn })
  },
  toIntro: () => set({ phase: 'intro', overlay: null, nearby: null, note: null, worldLoaded: false }),
  setNearby: (id) => {
    if (get().nearby !== id) set({ nearby: id })
  },
  interact: () => {
    const { phase, nearby } = get()
    if (phase !== 'explore' || !nearby) return
    if (nearby === 'ball') set({ phase: 'minigame', note: null })
    else set({ phase: 'overlay', overlay: nearby, note: null })
  },
  exitMinigame: () => {
    if (get().phase === 'minigame') set({ phase: 'explore' })
  },
  clearNote: () => set({ note: null }),
}))
