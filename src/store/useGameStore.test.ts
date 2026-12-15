import { beforeEach, describe, expect, it } from 'vitest'
import { useGameStore } from './useGameStore'

const s = () => useGameStore.getState()

beforeEach(() => s().toIntro())

describe('game flow', () => {
  it('starts on the intro and enters the world on start', () => {
    expect(s().phase).toBe('intro')
    s().start()
    expect(s().phase).toBe('explore')
    expect(s().worldLoaded).toBe(true)
  })

  it('pauses and resumes only from the right phases', () => {
    s().pause()
    expect(s().phase).toBe('intro')
    s().start()
    s().pause()
    expect(s().phase).toBe('paused')
    s().resume()
    expect(s().phase).toBe('explore')
  })

  it('opens a section overlay only while exploring, and closing returns to the world', () => {
    s().openOverlay('projects')
    expect(s().phase).toBe('intro')
    s().start()
    s().openOverlay('projects')
    expect(s()).toMatchObject({ phase: 'overlay', overlay: 'projects' })
    s().closeOverlay()
    expect(s()).toMatchObject({ phase: 'explore', overlay: null })
  })

  it('recruiter mode opened from the intro goes back to the intro', () => {
    s().openRecruiter()
    expect(s().phase).toBe('recruiter')
    s().exitRecruiter()
    expect(s().phase).toBe('intro')
  })

  it('recruiter mode opened in the world goes back to a paused world', () => {
    s().start()
    s().openOverlay('skills')
    s().openRecruiter()
    expect(s()).toMatchObject({ phase: 'recruiter', overlay: null })
    s().exitRecruiter()
    expect(s().phase).toBe('paused')
  })

  it('back to intro unloads the world', () => {
    s().start()
    s().toIntro()
    expect(s()).toMatchObject({ phase: 'intro', worldLoaded: false, nearby: null })
  })

  it('only notifies when the nearby zone actually changes', () => {
    let calls = 0
    const unsub = useGameStore.subscribe(() => calls++)
    s().setNearby('contact')
    s().setNearby('contact')
    unsub()
    expect(calls).toBe(1)
  })

  it('E on a section opens its overlay; E at the ball only shows a note (shooting comes in Phase 5)', () => {
    s().start()
    s().setNearby('ball')
    s().interact()
    expect(s().phase).toBe('explore')
    expect(s().overlay).toBeNull()
    expect(s().note).toMatch(/5 SHOTS/)
    s().clearNote()
    expect(s().note).toBeNull()
    s().setNearby('projects')
    s().interact()
    expect(s().phase).toBe('overlay')
    expect(s().overlay).toBe('projects')
  })

  it('does nothing on E when nothing is near', () => {
    s().start()
    s().interact()
    expect(s().phase).toBe('explore')
    expect(s().note).toBeNull()
  })
})
