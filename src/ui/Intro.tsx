import gsap from 'gsap'
import { useLayoutEffect, useRef } from 'react'
import { identity } from '../data/portfolio'
import { motion } from '../design/tokens'
import { useGameStore } from '../store/useGameStore'
import { loadWorld } from '../lib/worldLoader'
import { motionAllowed } from './motion'

const preloadWorld = () => void loadWorld().catch(() => undefined)

export function Intro() {
  const root = useRef<HTMLDivElement>(null)
  const { start, openRecruiter } = useGameStore()

  useLayoutEffect(() => {
    if (!motionAllowed() || !root.current) return
    const ctx = gsap.context(() => {
      gsap.timeline({ defaults: { ease: motion.easeOut } })
        .from('[data-anim=band]', { xPercent: -120, skewX: -25, duration: motion.slow })
        .from('[data-anim=title] > *', { y: 120, opacity: 0, stagger: 0.08, duration: motion.base, ease: motion.punch }, 0.15)
        .from('[data-anim=cta] > *', { x: -40, opacity: 0, stagger: 0.06, duration: motion.base }, 0.45)
    }, root)
    return () => ctx.revert()
  }, [])

  return (
    <div ref={root} className="fixed inset-0 z-40 overflow-hidden bg-ink">
      <div data-anim="band" className="absolute -left-20 top-[18%] h-[46%] w-[130%] -rotate-6 bg-red" />
      <div className="absolute -right-10 top-[58%] h-6 w-[60%] -rotate-6 bg-yellow" />
      <div className="relative flex h-full flex-col justify-center px-10 md:px-24">
        <p className="font-mono text-sm uppercase tracking-[0.35em] text-cream/80">Portfolio de {identity.name}</p>
        <h1 data-anim="title" className="font-display font-extrabold uppercase italic leading-[0.8] text-cream">
          <span className="block text-[clamp(5rem,16vw,15rem)]">Gatta</span>
          <span className="block text-[clamp(2rem,5vw,4.5rem)] text-ink">Another Dimension</span>
        </h1>
        <div data-anim="cta" className="mt-12 flex flex-wrap items-center gap-4">
          <button
            onClick={start}
            onPointerEnter={preloadWorld}
            onFocus={preloadWorld}
            className="slab bg-cream px-8 py-3 pr-12 font-display text-3xl font-extrabold uppercase text-ink hover:bg-yellow"
          >
            Explorer le quartier
          </button>
          <button
            onClick={openRecruiter}
            className="border-2 border-cream px-6 py-3 font-display text-2xl font-bold uppercase text-cream hover:bg-cream hover:text-ink"
          >
            Mode recruteur
          </button>
        </div>
        <p className="mt-6 font-mono text-xs text-cream/70">
          ZQSD / WASD / flèches pour bouger · Shift pour courir · souris pour la caméra · E pour interagir
        </p>
      </div>
    </div>
  )
}
