import { describe, expect, it } from 'vitest'
import { busGains } from './bus'

describe('audio bus gains', () => {
  it('master follows the volume, 0 when muted; the SFX and music groups follow their own volumes, music under the effects', () => {
    expect(busGains({ muted: false, masterVolume: 0.6, sfxVolume: 0.5, musicVolume: 1 })).toEqual({ master: 0.6, sfx: 0.4, music: 0.3 })
    expect(busGains({ muted: true, masterVolume: 0.6, sfxVolume: 0.5, musicVolume: 1 }).master).toBe(0)
    expect(busGains({ muted: false, masterVolume: 1, sfxVolume: 1, musicVolume: 0 })).toEqual({ master: 1, sfx: 0.8, music: 0 })
  })
})
