import { SPOTS, type Spot } from './shot'

/**
 * 5 SHOTS CHALLENGE rules as a pure reducer: five spots in order, 2 points a basket (3 from
 * behind the arc), one resolve per shot, then the result with the best score.
 */

export type ShotsStep = 'intro' | 'ready' | 'charging' | 'flight' | 'feedback' | 'done'
export type FeedbackKind = 'swish' | 'rim' | 'miss'

export interface ShotRecord {
  spot: string
  made: boolean
  swish: boolean
  rim: boolean
  points: number
}

export interface ShotsState {
  step: ShotsStep
  index: number
  spot: Spot
  shotsLeft: number
  score: number
  results: ShotRecord[]
  feedback: { kind: FeedbackKind; points: number } | null
  lastGauge: number
  best: number
  newBest: boolean
}

export type ShotsAction =
  | { type: 'introDone' }
  | { type: 'charge' }
  | { type: 'release'; gauge: number }
  | { type: 'resolve'; made: boolean; swish: boolean; rim: boolean }
  | { type: 'next' }
  | { type: 'replay' }

export const SHOT_COUNT = SPOTS.length
export const MAX_SCORE = SPOTS.reduce((n, s) => n + s.points, 0)

export function initialShots(best: number): ShotsState {
  return {
    step: 'intro', index: 0, spot: SPOTS[0]!, shotsLeft: SHOT_COUNT, score: 0, results: [],
    feedback: null, lastGauge: 0, best, newBest: false,
  }
}

export function shotsReducer(s: ShotsState, a: ShotsAction): ShotsState {
  switch (a.type) {
    case 'introDone':
      return s.step === 'intro' ? { ...s, step: 'ready' } : s
    case 'charge':
      return s.step === 'ready' ? { ...s, step: 'charging' } : s
    case 'release':
      return s.step === 'charging' ? { ...s, step: 'flight', lastGauge: a.gauge } : s
    case 'resolve': {
      if (s.step !== 'flight') return s // one resolve per shot
      const points = a.made ? s.spot.points : 0
      const kind: FeedbackKind = !a.made ? 'miss' : a.swish ? 'swish' : 'rim'
      const record: ShotRecord = { spot: s.spot.id, made: a.made, swish: a.made && a.swish, rim: a.rim, points }
      return {
        ...s, step: 'feedback', score: s.score + points, results: [...s.results, record],
        shotsLeft: s.shotsLeft - 1, feedback: { kind, points },
      }
    }
    case 'next': {
      if (s.step !== 'feedback') return s
      const index = s.index + 1
      if (index >= SHOT_COUNT) {
        const newBest = s.score > s.best
        return { ...s, step: 'done', feedback: null, best: Math.max(s.best, s.score), newBest }
      }
      return { ...s, step: 'ready', index, spot: SPOTS[index]!, feedback: null }
    }
    case 'replay':
      return s.step === 'done' ? initialShots(s.best) : s
  }
}

// ——— best score (localStorage, versioned) ———

export const BEST_KEY = 'gatta.5shots.v1'
type Store = Pick<Storage, 'getItem' | 'setItem'>

export function loadBest(store: Store): number {
  try {
    const raw = store.getItem(BEST_KEY)
    if (!raw) return 0
    const data = JSON.parse(raw) as { v?: unknown; best?: unknown }
    const best = data.v === 1 ? data.best : undefined
    return typeof best === 'number' && Number.isInteger(best) && best >= 0 && best <= MAX_SCORE ? best : 0
  } catch {
    return 0
  }
}

export function saveBest(store: Store, score: number): void {
  try {
    if (score <= loadBest(store)) return
    store.setItem(BEST_KEY, JSON.stringify({ v: 1, best: score }))
  } catch {
    // private mode or quota: the best score just lasts for the session
  }
}
