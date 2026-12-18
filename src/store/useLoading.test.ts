import { beforeEach, describe, expect, it } from 'vitest'
import { READY_FRAMES, loadingProgress, loadingStep, useLoading, worldReady } from './useLoading'

const s = () => useLoading.getState()

beforeEach(() => {
  useLoading.setState(useLoading.getInitialState(), true)
})

describe('loading progress', () => {
  it('starts at 0 and is not ready', () => {
    expect(loadingProgress(s())).toBe(0)
    expect(worldReady(s())).toBe(false)
  })

  it('counts the bytes received over every download whose size is known', () => {
    s().report('code:a.js', 0, 3000)
    s().report('code:b.js', 0, 1000)
    s().report('avatar', 0, 1000)
    s().report('code:a.js', 1500, 3000)
    s().report('avatar', 1000, 1000)
    // 2500 of 5000 bytes, the downloads being 90 % of the bar
    expect(loadingProgress(s())).toBeCloseTo(0.9 * 0.5, 6)
  })

  it('never goes back when a download restarts (the avatar falls back to another file)', () => {
    s().report('avatar', 800, 1000)
    const before = loadingProgress(s())
    s().report('avatar', 0, 900)
    expect(loadingProgress(s())).toBeGreaterThanOrEqual(before)
  })

  it('reaches 1 only once the physics runs, the avatar is settled and the first frames are drawn', () => {
    s().report('code:a.js', 10, 10)
    s().report('avatar', 10, 10)
    expect(worldReady(s())).toBe(false)
    s().setPhysics(true)
    s().settleAvatar()
    for (let i = 0; i < READY_FRAMES - 1; i++) s().frame()
    expect(worldReady(s())).toBe(false)
    expect(loadingProgress(s())).toBeLessThan(1)
    s().frame()
    expect(worldReady(s())).toBe(true)
    expect(loadingProgress(s())).toBe(1)
  })

  it('starts over for the scene (not the downloads) when the world is unmounted', () => {
    s().report('code:a.js', 10, 10)
    s().setPhysics(true)
    s().frame()
    s().setPhysics(false)
    expect(s().frames).toBe(0)
    expect(loadingProgress(s())).toBeCloseTo(0.9, 6)
  })

  it('counts the frames only once the avatar is in place (its first frames compile its shaders)', () => {
    s().setPhysics(true)
    for (let i = 0; i < READY_FRAMES; i++) s().frame()
    expect(s().frames).toBe(0)
    s().settleAvatar()
    s().frame()
    expect(s().frames).toBe(1)
  })

  it('names the current step', () => {
    expect(loadingStep(s())).toMatch(/code/i)
    s().report('code:a.js', 10, 10)
    s().report('avatar', 5, 10)
    expect(loadingStep(s())).toMatch(/avatar/i)
    s().report('avatar', 10, 10)
    s().settleAvatar()
    expect(loadingStep(s())).toMatch(/physique/i)
    s().setPhysics(true)
    expect(loadingStep(s())).toMatch(/images/i)
  })
})
