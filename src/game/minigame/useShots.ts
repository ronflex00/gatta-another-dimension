import { create } from 'zustand'
import { initialShots, loadBest, saveBest, shotsReducer, type ShotsAction, type ShotsState } from './fiveShots'

const store = (): Storage | null => {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

interface Shots {
  game: ShotsState
  dispatch: (a: ShotsAction) => void
  /** New session (entering the court): best score read from storage. */
  reset: () => void
}

export const useShots = create<Shots>()((set, get) => ({
  game: initialShots(0),
  dispatch: (a) => {
    const prev = get().game
    const game = shotsReducer(prev, a)
    if (game === prev) return
    if (game.step === 'done' && prev.step !== 'done') {
      const s = store()
      if (s) saveBest(s, game.score)
    }
    set({ game })
  },
  reset: () => {
    const s = store()
    set({ game: initialShots(s ? loadBest(s) : 0) })
  },
}))
