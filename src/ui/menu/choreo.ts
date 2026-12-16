import { motion } from '../../design/tokens'

/**
 * Menu choreography: pure timeline builders, shared by the recruiter menu, its screens and (later)
 * the pause and options menus. The components hand them elements; the tests build the very same
 * timelines and measure them against the budgets in tokens.motion. Only transform and opacity move.
 */

type Tl = gsap.core.Timeline
export type Direction = 'forward' | 'back'

/** How the selected entry stands out: bigger, counter-tilted, pushed right. */
export const SELECTED = { scale: 1.1, rotate: -2.5, x: 18 } as const

export interface NavTargets {
  /** The animated part of each entry (the button; its row keeps its own static tilt). */
  entries: Element[]
  /** The red slab behind each entry, scaled from its left edge. */
  slabs: Element[]
  selected: number
  previous: number | null
  animate: boolean
}

export function buildNav(tl: Tl, { entries, slabs, selected, previous, animate }: NavTargets): Tl {
  if (!animate) {
    entries.forEach((el) => tl.set(el, { scale: 1, rotation: 0, x: 0, y: 0 }, 0))
    slabs.forEach((el, i) => tl.set(el, { scaleX: i === selected ? 1 : 0, transformOrigin: '0% 50%' }, 0))
    return tl
  }
  entries.forEach((el, i) => {
    if (i === selected) {
      tl.to(el, { scale: SELECTED.scale, rotation: SELECTED.rotate, x: SELECTED.x, y: 0, duration: motion.nav, ease: motion.overshoot }, 0)
    } else if (i === previous) {
      // the old entry drops a little, then falls back in line
      tl.to(el, { scale: 0.95, rotation: 1.5, x: 0, y: 7, duration: motion.nav * 0.4, ease: motion.easeIn }, 0)
      tl.to(el, { scale: 1, rotation: 0, y: 0, duration: motion.nav * 0.5, ease: motion.easeOut }, motion.nav * 0.4)
    } else {
      tl.to(el, { scale: 1, rotation: 0, x: 0, y: 0, duration: motion.nav * 0.6, ease: motion.easeOut }, 0)
    }
  })
  slabs.forEach((el, i) => {
    tl.to(el, {
      scaleX: i === selected ? 1 : 0,
      transformOrigin: i === selected ? '0% 50%' : '100% 50%',
      duration: i === selected ? motion.nav * 0.75 : motion.nav * 0.45,
      ease: i === selected ? motion.slam : motion.easeIn,
    }, 0)
  })
  return tl
}

/** Each band: duration and stagger. Going back is the same gesture, shorter and reversed. */
function wipeTiming(dir: Direction, phase: 'cover' | 'uncover') {
  if (dir === 'back') return { dur: 0.07, stagger: 0.0125 }
  return phase === 'cover' ? { dur: 0.1, stagger: 0.02 } : { dur: 0.1, stagger: 0.015 }
}

const span = (n: number, t: { dur: number; stagger: number }) => t.dur + t.stagger * Math.max(0, n - 1)

/** Diagonal red/black bands sweep in and cover the screen. */
export function buildCover(tl: Tl, bands: Element[], dir: Direction): Tl {
  const t = wipeTiming(dir, 'cover')
  const from = dir === 'forward' ? -100 : 100
  tl.fromTo(bands, { xPercent: from }, { xPercent: 0, duration: t.dur, ease: motion.slam, stagger: t.stagger })
  return tl
}

/** …and carry on across, uncovering the new screen. */
export function buildUncover(tl: Tl, bands: Element[], dir: Direction): Tl {
  const t = wipeTiming(dir, 'uncover')
  const to = dir === 'forward' ? 100 : -100
  tl.to(bands, { xPercent: to, duration: t.dur, ease: motion.easeIn, stagger: t.stagger })
  return tl
}

/** The stagger shrinks on busy screens so the whole entrance always fits the budget. */
const enterStagger = (n: number) => Math.min(motion.stagger, 0.1 / Math.max(1, n - 1))

/** The new screen's pieces slam in one after another (or simply fade in). */
export function buildEnter(tl: Tl, pieces: Element[], animate: boolean): Tl {
  if (pieces.length === 0) return tl
  if (!animate) {
    tl.fromTo(pieces, { opacity: 0 }, { opacity: 1, duration: motion.fade, ease: 'none', clearProps: 'opacity' })
    return tl
  }
  tl.fromTo(
    pieces,
    { opacity: 0, x: -36, rotation: -3 },
    { opacity: 1, x: 0, rotation: 0, duration: motion.piece, ease: motion.slam, stagger: enterStagger(pieces.length), clearProps: 'opacity,transform' },
  )
  return tl
}

/** Total time from the key press to a settled screen (the tests check it against the real timelines). */
export function screenDuration(dir: Direction, pieces: number, bands = 5): number {
  const cover = span(bands, wipeTiming(dir, 'cover'))
  const uncover = span(bands, wipeTiming(dir, 'uncover'))
  const enter = motion.piece + enterStagger(pieces) * Math.max(0, pieces - 1)
  return cover + Math.max(uncover, enter)
}

/** Resting tilt of each project card: no two neighbours alike. */
export const CARD_TILTS = [-2.5, 1.8, -1.4, 2.4, -2, 1.2, -1.7, 2]

/** The focused card pops forward and straightens; the others settle back to their tilt. */
export function buildCards(tl: Tl, cards: Element[], focused: number, animate: boolean): Tl {
  cards.forEach((el, i) => {
    const vars = i === focused
      ? { scale: 1.05, rotation: 0, y: -12 }
      : { scale: 1, rotation: CARD_TILTS[i % CARD_TILTS.length]!, y: 0 }
    if (animate) tl.to(el, { ...vars, duration: i === focused ? motion.nav : motion.nav * 0.6, ease: i === focused ? motion.overshoot : motion.easeOut }, 0)
    else tl.set(el, vars, 0)
  })
  return tl
}
