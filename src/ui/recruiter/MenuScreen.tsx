import { useEffect, useLayoutEffect, useRef } from 'react'
import { playSfx } from '../../audio/sfx'
import { motion } from '../../design/tokens'
import { buildEnter, buildNav } from '../menu/choreo'
import type { TransitionManager } from '../menu/transitions'
import { motionAllowed } from '../motion'
import { MENU, entryLayout, previewFor, step, wheelSteps } from './menuModel'
import { RansomTitle } from './RansomTitle'

interface Props {
  manager: TransitionManager
  index: number
  onSelect: (i: number) => void
  onOpen: (i: number) => void
}

export const poseUrl = (id: string) => `${import.meta.env.BASE_URL}menu/pose-${id}.webp`
const wideLayout = () => typeof window.matchMedia === 'function' && window.matchMedia('(min-width: 64rem)').matches

/** The main menu: a diagonal list, the preview of the selected entry and the avatar's pose. */
export function MenuScreen({ manager, index, onSelect, onOpen }: Props) {
  const root = useRef<HTMLDivElement>(null)
  const buttons = useRef<(HTMLButtonElement | null)[]>([])
  const slabs = useRef<(HTMLSpanElement | null)[]>([])
  const pose = useRef<HTMLImageElement>(null)
  const preview = useRef<HTMLDivElement>(null)
  const previous = useRef<number | null>(null)
  const wheel = useRef(0)
  const selected = MENU[index]!
  const facts = previewFor(selected.id).facts

  // The whole menu slams in on mount; every pose is fetched now so switching never waits.
  useLayoutEffect(() => {
    const el = root.current
    if (!el) return
    manager.run('enter', (tl) => buildEnter(tl, Array.from(el.querySelectorAll('[data-piece]')), motionAllowed()))
    for (const m of MENU) new Image().src = poseUrl(m.id)
  }, [manager])

  // Selection: the slab claps onto the new entry, the old one drops back in line.
  useLayoutEffect(() => {
    const first = previous.current === null
    const animate = !first && motionAllowed()
    manager.run('nav', (tl) => buildNav(tl, {
      entries: buttons.current.filter((b): b is HTMLButtonElement => !!b),
      slabs: slabs.current.filter((s): s is HTMLSpanElement => !!s),
      selected: index,
      previous: previous.current,
      animate,
    }))
    if (animate && pose.current && preview.current) {
      manager.run('pose', (tl) => {
        tl.fromTo(pose.current, { x: 60, opacity: 0.3, rotation: 4 }, { x: 0, opacity: 1, rotation: 0, duration: motion.nav, ease: motion.overshoot }, 0)
        tl.fromTo(preview.current, { x: -28, opacity: 0 }, { x: 0, opacity: 1, duration: motion.nav * 0.8, ease: motion.slam }, 0)
      })
    }
    if (first) buttons.current[index]?.focus({ preventScroll: true })
    previous.current = index
  }, [index, manager])

  const select = (i: number, focus = true) => {
    if (i !== index) {
      playSfx('uiMove')
      onSelect(i)
    }
    if (focus) buttons.current[i]?.focus({ preventScroll: true })
  }

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      const t = e.target
      const onControl = t instanceof HTMLElement && /^(BUTTON|A)$/.test(t.tagName)
      if (e.key === 'ArrowDown') select(step(index, 1))
      else if (e.key === 'ArrowUp') select(step(index, -1))
      else if (e.key === 'Home') select(0)
      else if (e.key === 'End') select(MENU.length - 1)
      else if ((e.key === 'Enter' || e.key === ' ') && !onControl && !e.repeat) onOpen(index)
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', down)
    return () => window.removeEventListener('keydown', down)
  })

  return (
    <div
      ref={root}
      className="rhome"
      onWheel={(e) => {
        if (!wideLayout()) return
        const r = wheelSteps(wheel.current, e.deltaY)
        wheel.current = r.rest
        if (r.steps) select(step(index, r.steps))
      }}
    >
      <nav aria-label="Sections" className="rnav">
        <ol className="rnav__list">
          {MENU.map((m, i) => {
            const l = entryLayout(i)
            const on = i === index
            return (
              <li key={m.id} className="rnav__row" style={{ '--x': l.x, '--r': l.rotate, '--s': l.scale } as React.CSSProperties}>
                <div data-piece>
                  <button
                    ref={(b) => { buttons.current[i] = b }}
                    type="button"
                    className={`rentry ${on ? 'is-selected' : ''}`}
                    aria-current={on ? 'true' : undefined}
                    aria-describedby={on ? 'rpreview-facts' : undefined}
                    tabIndex={on ? 0 : -1}
                    onPointerMove={() => i !== index && select(i)}
                    onFocus={() => i !== index && select(i, false)}
                    onClick={() => onOpen(i)}
                  >
                    <span ref={(s) => { slabs.current[i] = s }} className="rentry__hl" aria-hidden="true">
                      <span className="rentry__echo" />
                      <span className="rentry__fill" />
                    </span>
                    <span className="rentry__num" aria-hidden="true">{String(i + 1).padStart(2, '0')}</span>
                    <span className="rentry__label">{m.title}</span>
                  </button>
                </div>
              </li>
            )
          })}
        </ol>
      </nav>

      <div className="rpreview" data-piece>
        <div ref={preview}>
          <p className="rpreview__kicker">{selected.kicker}</p>
          <RansomTitle as="p" text={selected.title} className="rpreview__title" />
          <ul id="rpreview-facts" className="rpreview__facts">
            {facts.map((f) => <li key={f}>{f}</li>)}
          </ul>
          <p className="rpreview__open" aria-hidden="true"><kbd>Entrée</kbd> ouvrir</p>
        </div>
      </div>

      <figure className="rpose" data-piece>
        <div className="rpose__burst" aria-hidden="true" />
        <div className="rpose__idle">
          <img ref={pose} src={poseUrl(selected.id)} alt="Avatar 3D de Gatta" width={600} height={900} decoding="async" />
        </div>
      </figure>
    </div>
  )
}
