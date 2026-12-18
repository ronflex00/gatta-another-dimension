import { render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useMusic } from './useMusic'

/** A stand-in for the browser's AudioContext (jsdom has none): counts creations, accepts the node graph. */
function fakeAudio() {
  const param = () => ({ value: 0, setValueAtTime: vi.fn(), setTargetAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() })
  const node = () => ({ connect: vi.fn((n) => n), disconnect: vi.fn(), gain: param(), frequency: param(), Q: param(), delayTime: param(), detune: param(), start: vi.fn(), stop: vi.fn(), type: '' })
  const created = vi.fn()
  class Ctx {
    state = 'running'
    currentTime = 0
    sampleRate = 8000
    destination = node()
    constructor() { created() }
    resume = () => Promise.resolve()
    createGain = node
    createBiquadFilter = node
    createDelay = node
    createOscillator = node
    createBufferSource = () => ({ ...node(), buffer: null })
    createBuffer = (_c: number, n: number) => ({ sampleRate: 8000, getChannelData: () => new Float32Array(n) })
  }
  return { Ctx, created }
}

function Host() {
  useMusic(true)
  return null
}

describe('music start', () => {
  afterEach(() => {
    // @ts-expect-error test cleanup
    delete window.AudioContext
  })

  it('creates no audio context before the visitor clicks or presses a key, then starts once', () => {
    const { Ctx, created } = fakeAudio()
    // @ts-expect-error the fake stands in for the DOM type
    window.AudioContext = Ctx
    render(<Host />)
    expect(created).not.toHaveBeenCalled()
    window.dispatchEvent(new Event('pointerdown'))
    expect(created).toHaveBeenCalledTimes(1)
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'a' }))
    expect(created).toHaveBeenCalledTimes(1)
  })
})
