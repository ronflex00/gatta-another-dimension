import { beforeEach, describe, expect, it } from 'vitest'
import { QUALITY_KEY } from '../game/render/quality'
import { DEFAULTS, LOOK_KEY, MOTION_KEY, MUTE_KEY, VOLUME_KEY, loadJson, useSettings } from './useSettings'

describe('settings store', () => {
  beforeEach(() => {
    localStorage.clear()
    useSettings.setState({ qualityMode: 'auto', autoLow: false, muted: false, reduceMotion: false, ...DEFAULTS })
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

  it('persists the volumes, clamped to 0..1', () => {
    useSettings.getState().setVolume('master', 1.4)
    useSettings.getState().setVolume('sfx', -0.2)
    useSettings.getState().setVolume('music', 0.35)
    expect(useSettings.getState().masterVolume).toBe(1)
    expect(useSettings.getState().sfxVolume).toBe(0)
    expect(useSettings.getState().musicVolume).toBe(0.35)
    expect(JSON.parse(localStorage.getItem(VOLUME_KEY)!)).toEqual({ master: 1, sfx: 0, music: 0.35 })
  })

  it('persists the look settings: sensitivity clamped to 0.25..2, invert Y', () => {
    useSettings.getState().setSensitivity(5)
    expect(useSettings.getState().sensitivity).toBe(2)
    useSettings.getState().setSensitivity(0.1)
    expect(useSettings.getState().sensitivity).toBe(0.25)
    useSettings.getState().setInvertY(true)
    expect(JSON.parse(localStorage.getItem(LOOK_KEY)!)).toEqual({ sensitivity: 0.25, invertY: true })
  })

  it('reset restores every default and keeps the reset choices', () => {
    const st = useSettings.getState()
    st.setVolume('master', 0.2); st.setVolume('music', 0.1); st.setSensitivity(1.8); st.setInvertY(true); st.setReduceMotion(true); st.setQualityMode('low'); st.toggleMute()
    useSettings.getState().resetAll()
    const after = useSettings.getState()
    expect([after.masterVolume, after.sfxVolume, after.musicVolume, after.sensitivity, after.invertY]).toEqual([DEFAULTS.masterVolume, DEFAULTS.sfxVolume, DEFAULTS.musicVolume, DEFAULTS.sensitivity, DEFAULTS.invertY])
    expect([after.muted, after.reduceMotion, after.qualityMode]).toEqual([false, false, 'auto'])
    expect(JSON.parse(localStorage.getItem(LOOK_KEY)!)).toEqual({ sensitivity: 1, invertY: false })
  })

  it('reads stored JSON defensively (corrupt or missing values fall back)', () => {
    localStorage.setItem(VOLUME_KEY, '{not json')
    expect(loadJson(VOLUME_KEY)).toEqual({})
    localStorage.setItem(VOLUME_KEY, '{"master":0.5}')
    expect(loadJson(VOLUME_KEY)).toEqual({ master: 0.5 })
  })
})
