import gsap from 'gsap'
import { afterEach, describe, expect, it } from 'vitest'
import { TransitionManager } from './transitions'

const box = () => document.body.appendChild(document.createElement('div'))

describe('TransitionManager (one live timeline per channel, interruptible)', () => {
  const tm = new TransitionManager()
  afterEach(() => tm.killAll())

  it('kills the running timeline of a channel when a new one starts: animations never pile up', () => {
    const el = box()
    const first = tm.run('nav', (tl) => tl.to(el, { x: 100, duration: 1 }))
    const second = tm.run('nav', (tl) => tl.to(el, { x: 200, duration: 1 }))
    expect(first.isActive()).toBe(false)
    expect(first.paused() || !first.isActive()).toBe(true)
    expect(tm.live('nav')).toBe(second)
    expect(gsap.getTweensOf(el).filter((t) => t.isActive() || !t.progress()).length).toBeLessThanOrEqual(1)
  })

  it('can finish the previous timeline instead (end state and callbacks), e.g. a screen change', () => {
    const el = box()
    let swapped = false
    tm.run('screen', (tl) => tl.to(el, { x: 50, duration: 1 }).call(() => { swapped = true }))
    tm.run('screen', (tl) => tl.to(el, { x: 0, duration: 1 }), { finishPrevious: true })
    expect(swapped).toBe(true)
  })

  it('keeps channels independent', () => {
    const a = tm.run('nav', (tl) => tl.to(box(), { x: 1, duration: 1 }))
    const b = tm.run('screen', (tl) => tl.to(box(), { x: 1, duration: 1 }))
    expect(tm.live('nav')).toBe(a)
    expect(tm.live('screen')).toBe(b)
  })

  it('forgets a timeline once it completes, and kills everything on unmount', () => {
    const tl = tm.run('nav', (t) => t.to(box(), { x: 1, duration: 0.5 }))
    tl.progress(1)
    expect(tm.live('nav')).toBeUndefined()
    const s = tm.run('screen', (t) => t.to(box(), { x: 1, duration: 1 }))
    tm.killAll()
    expect(tm.live('screen')).toBeUndefined()
    expect(s.isActive()).toBe(false)
  })
})
