import { beforeEach, describe, expect, it } from 'vitest'
import { QUALITY_KEY } from '../game/render/quality'
import { MOTION_KEY, MUTE_KEY, useSettings } from './useSettings'

describe('settings store', () => {
  beforeEach(() => {
    localStorage.clear()
    useSettings.setState({ qualityMode: 'auto', autoLow: false, muted: false, reduceMotion: false })
  })

  it('persists the quality mode and resets the auto fallback when the mode changes', () => {
    useSettings.getState().setAutoLow()
    expect(useSettings.getState().quality()).toBe('low')
    useSettings.getState().setQualityMode('high')
    expect(localStorage.getItem(QUALITY_KEY)).toBe('high')
    expect(useSettings.getState().quality()).toBe('high')
    useSettings.getState().setQualityMode('auto')
    expect(useSettings.getState().autoLow).toBe(false)
  })

  it('toggles and persists mute', () => {
    useSettings.getState().toggleMute()
    expect(useSettings.getState().muted).toBe(true)
    expect(localStorage.getItem(MUTE_KEY)).toBe('1')
    useSettings.getState().toggleMute()
    expect(localStorage.getItem(MUTE_KEY)).toBe('0')
  })

  it('persists the « réduire les animations » option', () => {
    useSettings.getState().setReduceMotion(true)
    expect(useSettings.getState().reduceMotion).toBe(true)
    expect(localStorage.getItem(MOTION_KEY)).toBe('1')
    useSettings.getState().setReduceMotion(false)
    expect(localStorage.getItem(MOTION_KEY)).toBe('0')
  })
})
