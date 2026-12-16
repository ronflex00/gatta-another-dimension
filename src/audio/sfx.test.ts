import { describe, expect, it } from 'vitest'
import { UI_SOUNDS, impactGain, playSfx } from './sfx'

describe('sfx', () => {
  it('scales impact sounds with the impact speed, within bounds', () => {
    expect(impactGain(0)).toBe(0)
    expect(impactGain(2)).toBeGreaterThan(impactGain(1))
    expect(impactGain(100)).toBeLessThanOrEqual(1)
  })

  it('stays silent (no throw) where Web Audio is missing, as in tests', () => {
    expect(() => playSfx('rim', 4)).not.toThrow()
    expect(() => playSfx('crowd')).not.toThrow()
  })

  it('keeps the menu sounds short and discreet: move < validate, back falls in pitch', () => {
    for (const [k, s] of Object.entries(UI_SOUNDS)) {
      const end = Math.max(...s.notes.map((n) => n.at + n.len))
      expect(end, k).toBeLessThanOrEqual(0.16)
      for (const n of s.notes) expect(n.gain, k).toBeLessThanOrEqual(0.22)
    }
    expect(UI_SOUNDS.uiMove.notes.length).toBe(1)
    expect(UI_SOUNDS.uiConfirm.notes.length).toBeGreaterThan(1)
    const back = UI_SOUNDS.uiBack.notes
    expect(back[back.length - 1]!.f1).toBeLessThan(back[0]!.f0)
    expect(() => playSfx('uiMove')).not.toThrow()
  })
})
