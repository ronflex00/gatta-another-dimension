import { describe, expect, it } from 'vitest'
import { COURT } from '../game/world/court'
import { BAR_STEPS, COURT_AREA, LOOP_BARS, TEMPO, courtWeight, dueSteps, eventsAt, musicLevel, stepTime } from './music'

const LOOP = BAR_STEPS * LOOP_BARS
const kinds = (step: number, court = 0) => eventsAt(step, court).map((e) => e.kind)

describe('street groove (composition)', () => {
  it('plays a steady back beat: kick on the one, snare on two and four of every bar', () => {
    for (let bar = 0; bar < LOOP_BARS; bar++) {
      const b = bar * BAR_STEPS
      expect(kinds(b)).toContain('kick')
      expect(kinds(b + 4)).toContain('snare')
      expect(kinds(b + 12)).toContain('snare')
    }
  })

  it('loops: the street layer repeats every 8 bars, except the fill that closes every other loop', () => {
    for (let s = 0; s < LOOP - BAR_STEPS; s++) expect(eventsAt(s + 2 * LOOP, 0)).toEqual(eventsAt(s, 0))
    const lastBar = (loop: number) => Array.from({ length: BAR_STEPS }, (_, i) => eventsAt(loop * LOOP + LOOP - BAR_STEPS + i, 0)).flat()
    expect(lastBar(1).length).toBeGreaterThan(lastBar(0).length)
  })

  it('keeps every pitched note in F minor (Db, Eb, Ab, Bb; E only in the turnaround chord)', () => {
    const scale = new Set([5, 7, 8, 10, 0, 1, 3]) // F G Ab Bb C Db Eb
    for (let s = 0; s < LOOP; s++) {
      for (const e of eventsAt(s, 1)) {
        for (const m of e.notes ?? []) {
          const pc = m % 12
          const turnaround = Math.floor(s / BAR_STEPS) >= 6 && pc === 4
          expect(scale.has(pc) || turnaround, `step ${s} ${e.kind} midi ${m}`).toBe(true)
        }
      }
    }
  })

  it('adds the court layer only near the court, scaled by how near', () => {
    const near = Array.from({ length: LOOP }, (_, s) => eventsAt(s, 1)).flat()
    const far = Array.from({ length: LOOP }, (_, s) => eventsAt(s, 0)).flat()
    const court = near.filter((e) => e.layer === 'court')
    expect(far.some((e) => e.layer === 'court')).toBe(false)
    expect(new Set(court.map((e) => e.kind))).toEqual(new Set(['clap', 'shaker', 'lead']))
    const half = Array.from({ length: LOOP }, (_, s) => eventsAt(s, 0.5)).flat().filter((e) => e.layer === 'court')
    expect(half.length).toBe(court.length)
    expect(half[0]!.gain).toBeCloseTo(court[0]!.gain / 2)
  })

  it('swings the off-beat sixteenths at a relaxed tempo', () => {
    expect(TEMPO).toBeGreaterThanOrEqual(80)
    expect(TEMPO).toBeLessThanOrEqual(95)
    const d = stepTime(1) - stepTime(0), e = stepTime(2) - stepTime(1)
    expect(d).toBeGreaterThan(e)
    expect(stepTime(2)).toBeCloseTo(2 * 60 / TEMPO / 4)
  })
})

describe('court proximity', () => {
  it('uses the court of the world', () => {
    expect(COURT_AREA).toEqual({ x0: COURT.x0, x1: COURT.x1, z0: COURT.baseline, z1: COURT.mid })
  })

  it('is 1 on the court, fades out over 20 m, 0 on the plaza', () => {
    expect(courtWeight(0, -72)).toBe(1)
    expect(courtWeight(0, -60)).toBeGreaterThan(0)
    expect(courtWeight(0, -60)).toBeLessThan(1)
    expect(courtWeight(0, -40)).toBe(0)
    expect(courtWeight(0, 4)).toBe(0)
    expect(courtWeight(0, -62)).toBeGreaterThan(courtWeight(0, -58))
  })
})

describe('scheduler', () => {
  it('schedules each step once, a little ahead of the audio clock', () => {
    const cursor = { origin: 1, step: 0 }
    expect(dueSteps(cursor, 1, 0.12).map((x) => x.step)).toEqual([0])
    expect(dueSteps(cursor, 1.05, 0.12)).toEqual([])
    const c = dueSteps(cursor, 1.2, 0.12)
    expect(c.map((x) => x.step)).toEqual([1])
    expect(c.every((x) => x.time >= 1.2)).toBe(true)
  })

  it('after a stall (hidden tab) skips what was missed instead of playing it all at once', () => {
    const cursor = { origin: 0, step: 0 }
    dueSteps(cursor, 0, 0.12)
    const late = dueSteps(cursor, 30, 0.12)
    expect(late.length).toBeLessThanOrEqual(2)
    expect(late.every((x) => x.time >= 30)).toBe(true)
  })
})

describe('mix by app phase', () => {
  it('plays in the street and at the court, lower in menus, silent on the title and the recruiter page', () => {
    expect(musicLevel('explore', false)).toBe(1)
    expect(musicLevel('minigame', false)).toBeLessThan(1)
    expect(musicLevel('paused', false)).toBeLessThan(musicLevel('minigame', false))
    expect(musicLevel('overlay', false)).toBeLessThan(1)
    expect(musicLevel('intro', false)).toBe(0)
    expect(musicLevel('recruiter', false)).toBe(0)
    expect(musicLevel('explore', true)).toBe(0)
  })
})
