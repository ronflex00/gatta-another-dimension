import gsap from 'gsap'
import { describe, expect, it } from 'vitest'
import { motion } from '../../design/tokens'
import { SELECTED, buildCards, buildCover, buildEnter, buildNav, buildUncover, screenDuration } from './choreo'

const els = (n: number) => Array.from({ length: n }, () => document.createElement('div'))
const tl = () => gsap.timeline({ paused: true })

describe('menu choreography (real GSAP timelines)', () => {
  it('moves the selection within the 180 ms navigation budget', () => {
    const entries = els(8)
    const slabs = els(8)
    const t = tl()
    buildNav(t, { entries, slabs, selected: 3, previous: 2, animate: true })
    expect(t.duration()).toBeGreaterThan(0)
    expect(t.duration()).toBeLessThanOrEqual(motion.budgetNav)
  })

  it('ends with the new entry grown and tilted and every other entry back at rest', () => {
    const entries = els(4)
    const slabs = els(4)
    const t = tl()
    buildNav(t, { entries, slabs, selected: 1, previous: 0, animate: true })
    t.progress(1)
    expect(gsap.getProperty(entries[1]!, 'scale')).toBeCloseTo(SELECTED.scale)
    expect(gsap.getProperty(entries[1]!, 'rotation')).toBeCloseTo(SELECTED.rotate)
    expect(gsap.getProperty(slabs[1]!, 'scaleX')).toBeCloseTo(1)
    for (const i of [0, 2, 3]) {
      expect(gsap.getProperty(entries[i]!, 'scale')).toBeCloseTo(1)
      expect(gsap.getProperty(slabs[i]!, 'scaleX')).toBeCloseTo(0)
    }
  })

  it('opens a screen (wipe, then pieces) within the 450 ms budget, going back is shorter', () => {
    const bands = els(5)
    const pieces = els(14)
    const cover = tl()
    buildCover(cover, bands, 'forward')
    const uncover = tl()
    buildUncover(uncover, bands, 'forward')
    const enter = tl()
    buildEnter(enter, pieces, true)
    expect(cover.duration()).toBeLessThanOrEqual(motion.wipe + 0.001)
    // the pieces enter while the bands slide off: the screen is settled when both are done
    const total = cover.duration() + Math.max(uncover.duration(), enter.duration())
    expect(total).toBeLessThanOrEqual(motion.budgetScreen)
    expect(screenDuration('forward', pieces.length, bands.length)).toBeCloseTo(total)

    const back = tl()
    buildCover(back, bands, 'back')
    expect(back.duration()).toBeLessThan(cover.duration())
    expect(screenDuration('back', pieces.length)).toBeLessThan(screenDuration('forward', pieces.length))
  })

  it('keeps the screen budget however many pieces a screen has', () => {
    expect(screenDuration('forward', 60)).toBeLessThanOrEqual(motion.budgetScreen)
  })

  it('with reduced motion: no transforms, only a short fade', () => {
    const pieces = els(5)
    const t = tl()
    buildEnter(t, pieces, false)
    expect(t.duration()).toBeLessThanOrEqual(motion.fade + 0.001)
    t.progress(0.01)
    expect(gsap.getProperty(pieces[0]!, 'x')).toBe(0)
    expect(gsap.getProperty(pieces[0]!, 'rotation')).toBe(0)

    const entries = els(3)
    const slabs = els(3)
    const nav = tl()
    buildNav(nav, { entries, slabs, selected: 2, previous: 0, animate: false })
    expect(nav.duration()).toBe(0)
    nav.progress(1)
    expect(gsap.getProperty(slabs[2]!, 'scaleX')).toBeCloseTo(1)
    expect(gsap.getProperty(entries[2]!, 'scale')).toBe(1)
  })

  it('pops the focused project card forward and settles the others', () => {
    const cards = els(5)
    const t = tl()
    buildCards(t, cards, 2, true)
    expect(t.duration()).toBeLessThanOrEqual(motion.budgetNav)
    t.progress(1)
    expect(gsap.getProperty(cards[2]!, 'rotation')).toBe(0)
    expect(gsap.getProperty(cards[2]!, 'scale')).toBeGreaterThan(1)
    expect(gsap.getProperty(cards[0]!, 'scale')).toBe(1)
    expect(gsap.getProperty(cards[0]!, 'rotation')).not.toBe(0)
  })
})
