import { describe, expect, it } from 'vitest'
import { BALL } from '../world/court'
import { AVATAR_CLIPS, dribbleBallY } from './ballSocket'

const { letGo, floor } = AVATAR_CLIPS.dribble

describe('dribbleBallY', () => {
  const top = 0.9
  it('stays in the hand at the top of the bounce and while the hand pushes', () => {
    expect(dribbleBallY(0, top, top)).toBeCloseTo(top, 6)
    expect(dribbleBallY(letGo * 0.5, top - 0.1, top)).toBeCloseTo(top - 0.1, 6)
  })

  it('touches the floor exactly once per cycle, at the documented time, never below it', () => {
    let min = Infinity
    let minU = -1
    for (let i = 0; i <= 600; i++) {
      const u = i / 600
      const y = dribbleBallY(u, top, top)
      expect(y).toBeGreaterThanOrEqual(BALL.r - 1e-9)
      if (y < min) { min = y; minU = u }
    }
    expect(min).toBeCloseTo(BALL.r, 6)
    expect(minU).toBeCloseTo(floor, 2)
  })

  it('comes back to the hand at the end of the cycle (seamless loop)', () => {
    expect(dribbleBallY(0.9999, top, top)).toBeCloseTo(top, 2)
  })
})

describe('clip timings exported by the Blender script', () => {
  it('releases the shot inside the Shoot clip, on a frame', () => {
    const { duration } = AVATAR_CLIPS.clips.Shoot
    expect(AVATAR_CLIPS.shootRelease).toBeGreaterThan(0)
    expect(AVATAR_CLIPS.shootRelease).toBeLessThan(duration)
    expect(Number.isInteger(Math.round(AVATAR_CLIPS.shootRelease * AVATAR_CLIPS.fps * 1e6) / 1e6)).toBe(true)
  })
  it('releases the ball above the head, in front of the body', () => {
    const [, y, z] = AVATAR_CLIPS.releaseBall
    expect(y).toBeGreaterThan(1.85)
    expect(z).toBeGreaterThan(0.15)
  })
})
