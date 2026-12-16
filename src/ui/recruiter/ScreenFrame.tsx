import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { sectionById, type SectionId } from '../../data/portfolio'
import { buildEnter } from '../menu/choreo'
import type { TransitionManager } from '../menu/transitions'
import { motionAllowed } from '../motion'
import { RansomTitle } from './RansomTitle'

interface Props {
  id: SectionId
  manager: TransitionManager
  onBack: () => void
  className?: string
  children: ReactNode
}

/** Shared grammar of every section screen: back, kicker, a massive slanted title, then the content. */
export function ScreenFrame({ id, manager, onBack, className = '', children }: Props) {
  const root = useRef<HTMLElement>(null)
  const meta = sectionById(id)

  useLayoutEffect(() => {
    const el = root.current
    if (!el) return
    el.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true })
    manager.run('enter', (tl) => buildEnter(tl, Array.from(el.querySelectorAll('[data-piece]')), motionAllowed()))
  }, [manager])

  return (
    <section ref={root} className={`rscreen ${className}`} aria-labelledby={`rscreen-${id}`}>
      <header className="rscreen__head">
        <button type="button" className="rback" onClick={onBack} data-piece>
          <span aria-hidden="true" className="rback__arrow">←</span> Menu <kbd aria-hidden="true">Échap</kbd>
        </button>
        <p className="rscreen__kicker" data-piece>{meta.kicker}</p>
        <div data-piece>
          <RansomTitle as="h2" id={`rscreen-${id}`} text={meta.title} tabIndex={-1} className="rscreen__title" />
        </div>
      </header>
      {children}
    </section>
  )
}
