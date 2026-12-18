import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { playSfx } from '../../audio/sfx'
import { buildNav } from './choreo'
import { TransitionManager } from './transitions'
import { motionAllowed } from '../motion'

export interface SlabEntry {
  label: string
  run: () => void
}

interface Props {
  /** Accessible name of the list (a navigation landmark). */
  label: string
  entries: readonly SlabEntry[]
  className?: string
}

/**
 * The recruiter menu's diagonal list, for short menus (pause, the 5 SHOTS result): the same
 * entries, selection slab, choreography and sounds. The first entry is focused on mount; the arrows,
 * Home and End move the selection (wrapping), Enter or a click runs the entry.
 */
export function SlabMenu({ label, entries, className = '' }: Props) {
  const buttons = useRef<(HTMLButtonElement | null)[]>([])
  const slabs = useRef<(HTMLSpanElement | null)[]>([])
  const previous = useRef<number | null>(null)
  const manager = useMemo(() => new TransitionManager(), [])
  const [index, setIndex] = useState(0)

  useEffect(() => () => manager.killAll(), [manager])

  useLayoutEffect(() => {
    const first = previous.current === null
    manager.run('nav', (tl) => buildNav(tl, {
      entries: buttons.current.filter((b): b is HTMLButtonElement => !!b),
      slabs: slabs.current.filter((s): s is HTMLSpanElement => !!s),
      selected: index,
      previous: previous.current,
      animate: !first && motionAllowed(),
    }))
    if (first) buttons.current[index]?.focus({ preventScroll: true })
    previous.current = index
  }, [index, manager])

  const select = (i: number, focus = true) => {
    const n = (i + entries.length) % entries.length
    if (n !== index) {
      playSfx('uiMove')
      setIndex(n)
    }
    if (focus) buttons.current[n]?.focus({ preventScroll: true })
  }

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      if (e.key === 'ArrowDown') select(index + 1)
      else if (e.key === 'ArrowUp') select(index - 1)
      else if (e.key === 'Home') select(0)
      else if (e.key === 'End') select(entries.length - 1)
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', down)
    return () => window.removeEventListener('keydown', down)
  })

  return (
    <nav aria-label={label}>
      <ol className={`rnav__list slabmenu ${className}`}>
        {entries.map((m, i) => {
          const on = i === index
          return (
            <li key={m.label} className="rnav__row" style={{ '--x': i * 0.35, '--r': -1.5, '--s': 1 } as React.CSSProperties}>
              <div data-piece>
                <button
                  ref={(b) => { buttons.current[i] = b }}
                  type="button"
                  className={`rentry ${on ? 'is-selected' : ''}`}
                  aria-current={on ? 'true' : undefined}
                  tabIndex={on ? 0 : -1}
                  onPointerMove={() => i !== index && select(i)}
                  onFocus={() => i !== index && select(i, false)}
                  onClick={() => { playSfx('uiConfirm'); m.run() }}
                >
                  <span ref={(s) => { slabs.current[i] = s }} className="rentry__hl" aria-hidden="true">
                    <span className="rentry__echo" />
                    <span className="rentry__fill" />
                  </span>
                  <span className="rentry__num" aria-hidden="true">{String(i + 1).padStart(2, '0')}</span>
                  <span className="rentry__label">{m.label}</span>
                </button>
              </div>
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
