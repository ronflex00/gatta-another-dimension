import { describe, expect, it } from 'vitest'
import { RUN_SPEED, WALK_SPEED } from '../player/movement'
import { AVATAR, GAIT } from './characterConfig'
import { advancePhase, blendForSpeed, selectLocomotion, startPhase } from './locomotion'

const sum = (b: { idle: number; walk: number; run: number }) => b.idle + b.walk + b.run

describe('selectLocomotion (dominant state, for debug and tests)', () => {
  it('idles when standing still', () => {
    expect(selectLocomotion(0, 'Idle')).toBe('Idle')
    expect(selectLocomotion(0, 'Walk')).toBe('Idle')
  })

  it('walks at walking speed and runs at running speed', () => {
    expect(selectLocomotion(WALK_SPEED, 'Idle')).toBe('Walk')
    expect(selectLocomotion(RUN_SPEED, 'Walk')).toBe('Run')
  })

  it('does not flicker around a threshold (hysteresis)', () => {
    const between = (AVATAR.thresholds.runEnter + AVATAR.thresholds.runExit) / 2
    expect(selectLocomotion(between, 'Walk')).toBe('Walk')
    expect(selectLocomotion(between, 'Run')).toBe('Run')
    const lowBetween = (AVATAR.thresholds.walkEnter + AVATAR.thresholds.walkExit) / 2
    expect(selectLocomotion(lowBetween, 'Idle')).toBe('Idle')
    expect(selectLocomotion(lowBetween, 'Walk')).toBe('Walk')
  })

  it('goes straight from run to idle when the player stops dead', () => {
    expect(selectLocomotion(0.05, 'Run')).toBe('Idle')
  })
})

describe('blendForSpeed (speed blend tree idle → walk → run)', () => {
  it('is pure idle when standing still', () => {
    const b = blendForSpeed(0)
    expect(b.idle).toBe(1)
    expect(b.walk + b.run).toBe(0)
  })

  it('is pure walk at the walk clip speed, played at its natural rate', () => {
    const b = blendForSpeed(GAIT.Walk.speed)
    expect(b.walk).toBeCloseTo(1)
    expect(b.rate).toBeCloseTo(1)
  })

  it('is pure run at the run clip speed, played at its natural rate', () => {
    const b = blendForSpeed(GAIT.Run.speed)
    expect(b.run).toBeCloseTo(1)
    expect(b.rate).toBeCloseTo(1)
  })

  it('keeps the weights normalised and shifts monotonically from walk to run', () => {
    let lastRun = -1
    for (let s = 0; s <= RUN_SPEED + 1; s += 0.1) {
      const b = blendForSpeed(s)
      expect(sum(b)).toBeCloseTo(1)
      expect(b.run).toBeGreaterThanOrEqual(lastRun - 1e-9)
      lastRun = b.run
    }
  })

  it('plays the blended gait at the rate where the planted foot keeps pace with the ground (zero slip)', () => {
    for (const s of [0.8, 1.5, WALK_SPEED, 3, 3.8, RUN_SPEED]) {
      const b = blendForSpeed(s)
      const gait = b.walk + b.run
      const natural = (b.walk * GAIT.Walk.speed + b.run * GAIT.Run.speed) / gait
      // foot speed of the blend = gait weight × blended natural speed × playback rate
      expect(gait * natural * b.rate, `speed ${s}`).toBeCloseTo(s, 5)
    }
  })

  it('bounds the playback rate at extreme speeds', () => {
    expect(blendForSpeed(0.05).rate).toBeGreaterThanOrEqual(AVATAR.timeScale.min)
    expect(blendForSpeed(100).rate).toBeLessThanOrEqual(AVATAR.timeScale.max)
  })

  it('cycles in a time between the two clip durations while blending', () => {
    const b = blendForSpeed((GAIT.Walk.speed + GAIT.Run.speed) / 2)
    const lo = Math.min(GAIT.Walk.duration, GAIT.Run.duration)
    const hi = Math.max(GAIT.Walk.duration, GAIT.Run.duration)
    expect(b.cycle).toBeGreaterThan(lo)
    expect(b.cycle).toBeLessThan(hi)
  })
})

describe('gait phase', () => {
  it('advances by rate / cycle and wraps into [0, 1)', () => {
    const b = blendForSpeed(GAIT.Walk.speed)
    const p = advancePhase(0.9, b, b.cycle * 0.25)
    expect(p).toBeCloseTo(0.15)
  })

  it('stands still while idle', () => {
    expect(advancePhase(0.3, blendForSpeed(0), 0.5)).toBe(0.3)
  })

  it('starts a walk from the passing pose nearest the current phase', () => {
    const [a, b] = GAIT.Walk.passing
    expect(GAIT.Walk.passing).toContain(startPhase(a! + 0.01))
    expect(startPhase(a! + 0.01)).toBe(a)
    expect(startPhase(b! + 0.01)).toBe(b)
  })
})
