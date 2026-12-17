import { describe, expect, it } from 'vitest'
import { FRAME_ORDER } from './frameOrder'

describe('frame order', () => {
  it('turns the player before the avatar plants its feet, after physics, and poses the hand before the mini-game', () => {
    expect(FRAME_ORDER.physics).toBeLessThan(FRAME_ORDER.player)
    expect(FRAME_ORDER.player).toBeLessThan(FRAME_ORDER.avatar)
    expect(FRAME_ORDER.avatar).toBeLessThan(FRAME_ORDER.minigame)
    for (const p of Object.values(FRAME_ORDER)) expect(p).toBeLessThan(0) // a positive priority stops R3F rendering
  })
})
