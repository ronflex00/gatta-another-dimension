import { describe, expect, it } from 'vitest'
import { SPOTS } from './shot'
import { BEST_KEY, initialShots, loadBest, saveBest, shotsReducer, type ShotsState } from './fiveShots'

const memory = () => {
  const m = new Map<string, string>()
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), raw: m }
}

const play = (s: ShotsState, outcome: { made: boolean; swish?: boolean; rim?: boolean }) => {
  s = shotsReducer(s, { type: 'charge' })
  s = shotsReducer(s, { type: 'release', gauge: 0.78 })
  s = shotsReducer(s, { type: 'resolve', made: outcome.made, swish: outcome.swish ?? outcome.made, rim: outcome.rim ?? false })
  return shotsReducer(s, { type: 'next' })
}

describe('5 SHOTS state machine', () => {
  it('starts with the intro, five shots to take and no score', () => {
    const s = initialShots(0)
    expect(s.step).toBe('intro')
    expect(s.shotsLeft).toBe(5)
    expect(s.score).toBe(0)
    expect(shotsReducer(s, { type: 'introDone' }).step).toBe('ready')
  })

  it('goes ready → charging → flight → feedback for each shot', () => {
    let s = shotsReducer(initialShots(0), { type: 'introDone' })
    s = shotsReducer(s, { type: 'charge' })
    expect(s.step).toBe('charging')
    s = shotsReducer(s, { type: 'release', gauge: 0.5 })
    expect(s.step).toBe('flight')
    expect(s.lastGauge).toBe(0.5)
    s = shotsReducer(s, { type: 'resolve', made: true, swish: true, rim: false })
    expect(s.step).toBe('feedback')
    expect(s.feedback).toEqual({ kind: 'swish', points: 2 })
  })

  it('scores 2 per basket, 3 behind the arc, and tells a rim-in from a swish and a miss', () => {
    let s = shotsReducer(initialShots(0), { type: 'introDone' })
    s = play(s, { made: true, swish: true })
    expect(s.score).toBe(2)
    s = shotsReducer(shotsReducer(shotsReducer(s, { type: 'charge' }), { type: 'release', gauge: 0.6 }), { type: 'resolve', made: true, swish: false, rim: true })
    expect(s.feedback).toEqual({ kind: 'rim', points: 2 })
    s = shotsReducer(s, { type: 'next' })
    s = shotsReducer(shotsReducer(shotsReducer(s, { type: 'charge' }), { type: 'release', gauge: 0.1 }), { type: 'resolve', made: false, swish: false, rim: false })
    expect(s.feedback).toEqual({ kind: 'miss', points: 0 })
    s = shotsReducer(s, { type: 'next' })
    s = play(s, { made: false })
    expect(s.spot).toBe(SPOTS[4])
    s = play(s, { made: true })
    expect(s.score).toBe(2 + 2 + 3)
  })

  it('ignores a second resolve for the same shot (no double counting)', () => {
    let s = shotsReducer(initialShots(0), { type: 'introDone' })
    s = shotsReducer(shotsReducer(s, { type: 'charge' }), { type: 'release', gauge: 0.78 })
    s = shotsReducer(s, { type: 'resolve', made: true, swish: true, rim: false })
    const again = shotsReducer(s, { type: 'resolve', made: true, swish: true, rim: false })
    expect(again.score).toBe(2)
    expect(again.results).toHaveLength(1)
  })

  it('ignores inputs that do not belong to the current step', () => {
    const s = initialShots(0)
    expect(shotsReducer(s, { type: 'charge' })).toBe(s)
    expect(shotsReducer(s, { type: 'release', gauge: 1 })).toBe(s)
  })

  it('plays a full cycle of five spots, then shows the result', () => {
    let s = shotsReducer(initialShots(0), { type: 'introDone' })
    const seen: string[] = []
    for (let i = 0; i < 5; i++) {
      expect(s.shotsLeft).toBe(5 - i)
      seen.push(s.spot.id)
      s = play(s, { made: i % 2 === 0 })
    }
    expect(seen).toEqual(SPOTS.map((p) => p.id))
    expect(s.step).toBe('done')
    expect(s.shotsLeft).toBe(0)
    expect(s.score).toBe(2 + 2 + 3)
    expect(s.results.map((r) => r.made)).toEqual([true, false, true, false, true])
  })

  it('records a new best score, and replays from scratch keeping the best', () => {
    let s = shotsReducer(initialShots(4), { type: 'introDone' })
    for (let i = 0; i < 5; i++) s = play(s, { made: i < 3 })
    expect(s.score).toBe(6)
    expect(s.best).toBe(6)
    expect(s.newBest).toBe(true)
    s = shotsReducer(s, { type: 'replay' })
    expect(s.step).toBe('intro')
    expect(s.score).toBe(0)
    expect(s.shotsLeft).toBe(5)
    expect(s.best).toBe(6)
    expect(s.newBest).toBe(false)
    s = shotsReducer(s, { type: 'introDone' })
    for (let i = 0; i < 5; i++) s = play(s, { made: false })
    expect(s.best).toBe(6)
    expect(s.newBest).toBe(false)
  })
})

describe('best score storage', () => {
  it('saves under a versioned key and reads it back', () => {
    const st = memory()
    expect(loadBest(st)).toBe(0)
    saveBest(st, 7)
    expect(JSON.parse(st.raw.get(BEST_KEY)!)).toEqual({ v: 1, best: 7 })
    expect(loadBest(st)).toBe(7)
  })

  it('never lowers the saved best', () => {
    const st = memory()
    saveBest(st, 9)
    saveBest(st, 4)
    expect(loadBest(st)).toBe(9)
  })

  it('survives corrupt or foreign data and a storage that throws', () => {
    const st = memory()
    st.raw.set(BEST_KEY, '{oops')
    expect(loadBest(st)).toBe(0)
    st.raw.set(BEST_KEY, JSON.stringify({ v: 1, best: 9999 }))
    expect(loadBest(st)).toBe(0) // impossible score: ignored
    const broken = { getItem: () => { throw new Error('denied') }, setItem: () => { throw new Error('quota') } }
    expect(loadBest(broken)).toBe(0)
    expect(() => saveBest(broken, 3)).not.toThrow()
  })
})
