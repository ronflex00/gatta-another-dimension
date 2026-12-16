import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { playSfx } from '../../audio/sfx'
import { projects } from '../../data/portfolio'
import { Draft } from '../Draft'
import { buildCards } from '../menu/choreo'
import type { TransitionManager } from '../menu/transitions'
import { motionAllowed } from '../motion'
import { wheelSteps } from './menuModel'
import { ScreenFrame } from './ScreenFrame'

interface Props {
  manager: TransitionManager
  onBack: () => void
}

const CONTEXT: Record<string, string> = { personnel: 'Projet perso', scolaire: 'Projet scolaire', professionnel: 'Projet pro' }

/**
 * Projets: a horizontal gallery of tilted cards holding every detail (no second click needed).
 * Arrows and the wheel move the current card, which pops forward; one card at a time sits in
 * the tab order (roving tabindex), its links follow it.
 */
export function ProjectsScreen({ manager, onBack }: Props) {
  const [current, setCurrent] = useState(0)
  const cards = useRef<(HTMLElement | null)[]>([])
  const list = useRef<HTMLUListElement>(null)
  const first = useRef(true)
  const wheel = useRef(0)

  useLayoutEffect(() => {
    const animate = !first.current && motionAllowed()
    manager.run('cards', (tl) => buildCards(tl, cards.current.filter((c): c is HTMLElement => !!c), current, animate))
    // scroll the gallery only (scrollIntoView would also scroll the fixed menu and the screen)
    const slot = cards.current[current]?.parentElement
    const g = list.current
    if (!first.current && slot && g) g.scrollTo?.({ left: slot.offsetLeft - (g.clientWidth - slot.offsetWidth) / 2, behavior: animate ? 'smooth' : 'auto' })
    first.current = false
  }, [current, manager])

  const move = (to: number) => {
    const i = Math.max(0, Math.min(projects.length - 1, to))
    if (i !== current) playSfx('uiMove')
    setCurrent(i)
    cards.current[i]?.focus({ preventScroll: true })
  }

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      const inCard = cards.current.some((c) => c && c.contains(document.activeElement))
      const delta = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0
      if (delta) move(inCard ? current + delta : current)
      else if (e.key === 'Home') move(0)
      else if (e.key === 'End') move(projects.length - 1)
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', down)
    return () => window.removeEventListener('keydown', down)
  })

  // A vertical wheel over the gallery walks the cards (native horizontal scrolling still works).
  useEffect(() => {
    const el = list.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return
      e.preventDefault()
      const r = wheelSteps(wheel.current, e.deltaY)
      wheel.current = r.rest
      if (r.steps) move(current + r.steps)
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  })

  return (
    <ScreenFrame id="projects" manager={manager} onBack={onBack} className="rscreen--projects">
      <p className="rgallery__hint" data-piece>
        <span className="rgallery__count">{String(current + 1).padStart(2, '0')} / {String(projects.length).padStart(2, '0')}</span>
        <span aria-hidden="true"><kbd>←</kbd><kbd>→</kbd> parcourir</span>
      </p>
      <ul ref={list} className="rgallery" aria-label="Projets">
        {projects.map((p, i) => (
          <li key={p.id} className="rgallery__slot" data-piece>
            <article
              ref={(el) => { cards.current[i] = el }}
              className={`pcard ${i === current ? 'is-current' : ''}`}
              tabIndex={i === current ? 0 : -1}
              aria-labelledby={`pcard-${p.id}`}
              onFocus={(e) => e.target === e.currentTarget && i !== current && setCurrent(i)}
              onPointerDown={() => i !== current && setCurrent(i)}
            >
              <span className="pcard__num" aria-hidden="true">{String(i + 1).padStart(2, '0')}</span>
              <p className="pcard__ctx">{CONTEXT[p.context] ?? p.context}</p>
              <h3 id={`pcard-${p.id}`} className="pcard__title">{p.title}</h3>
              <Draft status={p.status} />
              <p className="pcard__summary">{p.summary}</p>
              {p.stack.length > 0 && (
                <ul className="pcard__stack" aria-label="Technologies">
                  {p.stack.map((s) => <li key={s}>{s}</li>)}
                </ul>
              )}
              {p.todo && <p className="pcard__todo">À fournir : {p.todo}</p>}
              {p.links.length > 0 && (
                <p className="pcard__links">
                  {p.links.map((l) => (
                    <a key={l.href} href={l.href} target="_blank" rel="noreferrer" tabIndex={i === current ? 0 : -1}>
                      {l.label} <span aria-hidden="true">↗</span>
                    </a>
                  ))}
                </p>
              )}
            </article>
          </li>
        ))}
      </ul>
    </ScreenFrame>
  )
}
