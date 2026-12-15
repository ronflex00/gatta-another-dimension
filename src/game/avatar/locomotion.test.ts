import { describe, expect, it } from 'vitest'
import { RUN_SPEED, WALK_SPEED } from '../player/movement'
import { AVATAR } from './characterConfig'
import { clipTimeScale, selectLocomotion } from './locomotion'

describe('selectLocomotion', () => {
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

describe('clipTimeScale', () => {
  it('plays idle at normal speed', () => {
    expect(clipTimeScale('Idle', 0)).toBe(1)
  })

  it('matches the clip to the ground speed so the feet do not slide', () => {
    expect(clipTimeScale('Walk', AVATAR.naturalSpeed.Walk)).toBeCloseTo(1)
    expect(clipTimeScale('Run', AVATAR.naturalSpeed.Run * 1.1)).toBeCloseTo(1.1)
  })

  it('stays within sane bounds at extreme speeds', () => {
    expect(clipTimeScale('Walk', 0.01)).toBeGreaterThanOrEqual(0.5)
    expect(clipTimeScale('Run', 100)).toBeLessThanOrEqual(1.6)
  })
})
