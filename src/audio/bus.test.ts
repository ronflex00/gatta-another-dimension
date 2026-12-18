import { describe, expect, it } from 'vitest'
import { busGains } from './bus'

describe('audio bus gains', () => {
  it('master follows the volume, 0 when muted; the SFX group follows its own volume', () => {
    expect(busGains({ muted: false, masterVolume: 0.6, sfxVolume: 0.5 })).toEqual({ master: 0.6, sfx: 0.4 })
    expect(busGains({ muted: true, masterVolume: 0.6, sfxVolume: 0.5 }).master).toBe(0)
    expect(busGains({ muted: false, masterVolume: 1, sfxVolume: 1 })).toEqual({ master: 1, sfx: 0.8 })
  })
})
