import { describe, expect, it } from 'vitest'
import { intentFromCodes } from './keymap'

const intent = (...codes: string[]) => intentFromCodes(new Set(codes))

describe('intentFromCodes', () => {
  it('maps the physical W key (Z on AZERTY) to forward', () => {
    expect(intent('KeyW')).toEqual({ forward: 1, right: 0, run: false })
  })

  it('maps the physical A key (Q on AZERTY) to left', () => {
    expect(intent('KeyA').right).toBe(-1)
  })

  it('maps arrow keys like WASD', () => {
    expect(intent('ArrowDown').forward).toBe(-1)
    expect(intent('ArrowRight').right).toBe(1)
  })

  it('cancels opposite directions instead of picking one', () => {
    expect(intent('KeyW', 'KeyS').forward).toBe(0)
    expect(intent('ArrowLeft', 'KeyD').right).toBe(0)
  })

  it('runs with either Shift key', () => {
    expect(intent('ShiftLeft').run).toBe(true)
    expect(intent('ShiftRight').run).toBe(true)
  })

  it('ignores keys with no binding', () => {
    expect(intent('KeyP', 'Space')).toEqual({ forward: 0, right: 0, run: false })
  })
})
