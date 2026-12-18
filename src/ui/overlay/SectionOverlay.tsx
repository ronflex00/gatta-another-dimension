import gsap from 'gsap'
import { useCallback, useEffect, useLayoutEffect, useRef } from 'react'
import { playSfx } from '../../audio/sfx'
import { sectionById, type SectionId } from '../../data/portfolio'
import { motion } from '../../design/tokens'
import { useGameStore } from '../../store/useGameStore'
import { useSettings } from '../../store/useSettings'
import { buildEnter } from '../menu/choreo'
import { motionAllowed } from '../motion'
import { RansomTitle } from '../recruiter/RansomTitle'
import { SectionContent } from '../sections/SectionContent'
import { useFocusTrap } from '../useFocusTrap'
import './overlay.css'

/**
 * A section opened from the street (E at a landmark). Same grammar as the recruiter screens: a back
 * button, the kicker, a ransom-note title, then the content cards. The panel slams in from the left
 * and leaves the right edge of the street visible; Escape, the button or a click outside close it.
 */
export function SectionOverlay({ id }: { id: SectionId }) {
  const meta = sectionById(id)
  const root = useRef<HTMLDivElement>(null)
  const closing = useRef(false)
  const reduce = useSettings((s) => s.reduceMotion)
  useFocusTrap(root)

  useLayoutEffect(() => {
    const el = root.current
    if (!el) return
    const animate = motionAllowed()
    // a context, reverted on cleanup: a killed .from() would leave the panel off screen (StrictMode remounts)
    const ctx = gsap.context(() => {
      const tl = gsap.timeline()
      if (animate) {
        tl.from('[data-anim=backdrop]', { opacity: 0, duration: motion.snap, ease: 'none' }, 0)
        tl.from('[data-anim=panel]', { xPercent: -104, duration: motion.wipe, ease: motion.slam }, 0)
      }
      tl.add(buildEnter(gsap.timeline(), Array.from(el.querySelectorAll('[data-piece]')), animate), animate ? motion.wipe * 0.6 : 0)
    }, el)
    return () => ctx.revert()
  }, [])

  const close = useCallback(() => {
    if (closing.current) return
    closing.current = true
    playSfx('uiBack')
    const done = () => useGameStore.getState().closeOverlay()
    const el = root.current
    if (!motionAllowed() || !el) return done()
    gsap.timeline({ onComplete: done, defaults: { ease: motion.easeIn, duration: motion.wipeBack } })
      .to(el.querySelector('[data-anim=panel]'), { xPercent: -104 })
      .to(el.querySelector('[data-anim=backdrop]'), { opacity: 0 }, 0)
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') close()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [close])

  return (
    <div ref={root} role="dialog" aria-modal="true" aria-labelledby="overlay-title" className="uframe ovl" data-reduce-motion={reduce || undefined}>
      <div data-anim="backdrop" className="ovl__backdrop" onClick={close} />
      <div data-anim="panel" className="ovl__panel">
        <div className="ovl__bg" aria-hidden="true">
          <div className="ovl__dots" />
          <div className="ovl__stripe" />
        </div>
        <div className="ovl__scroll">
          <header className="ovl__head">
            <button type="button" className="rback" onClick={close} data-piece>
              <span aria-hidden="true" className="rback__arrow">←</span> Retour en ville <kbd>Échap</kbd>
            </button>
            <p className="ovl__kicker" data-piece>{meta.kicker}</p>
            <div data-piece>
              <RansomTitle as="h2" id="overlay-title" text={meta.title} className="ovl__title" />
            </div>
          </header>
          <div className="ovl__body" data-piece>
            <SectionContent id={id} />
          </div>
        </div>
      </div>
    </div>
  )
}
