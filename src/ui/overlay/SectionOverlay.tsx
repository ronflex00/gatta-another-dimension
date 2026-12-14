import gsap from 'gsap'
import { useCallback, useEffect, useLayoutEffect, useRef } from 'react'
import { sectionById, type SectionId } from '../../data/portfolio'
import { motion } from '../../design/tokens'
import { useGameStore } from '../../store/useGameStore'
import { motionAllowed } from '../motion'
import { useFocusTrap } from '../useFocusTrap'
import { SectionContent } from '../sections/SectionContent'

export function SectionOverlay({ id }: { id: SectionId }) {
  const meta = sectionById(id)
  const root = useRef<HTMLDivElement>(null)
  const closing = useRef(false)
  useFocusTrap(root)

  useLayoutEffect(() => {
    if (!motionAllowed() || !root.current) return
    const ctx = gsap.context(() => {
      gsap.timeline({ defaults: { ease: motion.easeOut } })
        .from('[data-anim=backdrop]', { opacity: 0, duration: motion.snap })
        .from('[data-anim=slab]', { xPercent: -110, skewX: -20, duration: motion.base }, 0)
        .from('[data-anim=title]', { x: -80, opacity: 0, duration: motion.base, ease: motion.punch }, 0.08)
        .from('[data-anim=body]', { y: 24, opacity: 0, duration: motion.base }, 0.16)
    }, root)
    return () => ctx.revert()
  }, [])

  const close = useCallback(() => {
    if (closing.current) return
    closing.current = true
    const done = () => useGameStore.getState().closeOverlay()
    if (!motionAllowed() || !root.current) return done()
    gsap.timeline({ onComplete: done, defaults: { ease: motion.easeIn, duration: motion.snap } })
      .to(root.current.querySelector('[data-anim=slab]'), { xPercent: 110, skewX: 20 })
      .to(root.current.querySelector('[data-anim=backdrop]'), { opacity: 0 }, 0)
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') close()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [close])

  return (
    <div ref={root} role="dialog" aria-modal="true" aria-labelledby="overlay-title" className="fixed inset-0 z-30">
      <div data-anim="backdrop" className="absolute inset-0 bg-ink/70" onClick={close} />
      <div data-anim="slab" className="slab absolute inset-y-0 left-0 w-full max-w-4xl overflow-y-auto bg-ink p-8 pr-14 shadow-[12px_0_0_0_#EF3E42] md:p-12">
        <div className="flex items-start justify-between gap-4">
          <div data-anim="title">
            <p className="font-mono text-xs uppercase tracking-[0.3em] text-red">{meta.kicker}</p>
            <h2 id="overlay-title" className="font-display text-6xl font-extrabold uppercase italic leading-[0.9] text-cream md:text-7xl">
              {meta.title}
            </h2>
          </div>
          <button
            onClick={close}
            className="shrink-0 -skew-x-12 bg-red px-3 py-1.5 font-mono text-sm font-medium uppercase text-cream hover:bg-cream hover:text-ink"
          >
            Fermer · Échap
          </button>
        </div>
        <div data-anim="body" className="mt-8">
          <SectionContent id={id} />
        </div>
      </div>
    </div>
  )
}
