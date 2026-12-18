import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { playSfx } from '../../audio/sfx'
import type { SectionId } from '../../data/portfolio'
import { useGameStore } from '../../store/useGameStore'
import { useSettings } from '../../store/useSettings'
import { buildCover, buildUncover, type Direction } from '../menu/choreo'
import { TransitionManager } from '../menu/transitions'
import { motionAllowed } from '../motion'
import { OptionsDialog } from '../options/OptionsDialog'
import { CtaDock } from './CtaDock'
import { MenuScreen } from './MenuScreen'
import { MENU } from './menuModel'
import { ProjectsScreen } from './ProjectsScreen'
import { SectionScreen } from './SectionScreen'
import './recruiter.css'

interface Props {
  /** Phone page: no 3D entry, no way back to the intro. */
  fallback?: boolean
}

const BANDS = 5
const isTyping = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))

/**
 * Recruiter mode: a JRPG-style main menu (8 sections) and one screen per section. Every piece of
 * information is at most two actions away (pick an entry, open it; or a number key), and the CV
 * and contact links stay on screen. Screen changes go through one TransitionManager: a new key
 * press finishes or kills the running timeline, never queues behind it. Never imports the 3D code.
 */
export function RecruiterMenu({ fallback = false }: Props) {
  const manager = useMemo(() => new TransitionManager(), [])
  const [screen, setScreen] = useState<SectionId | null>(null)
  const [index, setIndex] = useState(0)
  const wipe = useRef<HTMLDivElement>(null)
  /** Where the last request leads, even while its wipe is still covering the screen. */
  const intended = useRef<SectionId | null>(null)
  const reduce = useSettings((s) => s.reduceMotion)
  const [options, setOptions] = useState(false)
  const closeOptions = useCallback(() => setOptions(false), [])

  useEffect(() => () => manager.killAll(), [manager])

  const go = useCallback((target: SectionId | null) => {
    const dir: Direction = target ? 'forward' : 'back'
    intended.current = target
    playSfx(target ? 'uiConfirm' : 'uiBack')
    if (target) setIndex(MENU.findIndex((m) => m.id === target))
    const root = wipe.current
    if (!root || !motionAllowed()) {
      manager.live('screen')?.progress(1)
      setScreen(target)
      return
    }
    const bands = Array.from(root.children)
    manager.run('screen', (tl) => {
      tl.set(root, { visibility: 'visible' })
      buildCover(tl, bands, dir)
      tl.call(() => setScreen(target))
      buildUncover(tl, bands, dir)
      tl.set(root, { visibility: 'hidden' })
    }, { finishPrevious: true })
  }, [manager])

  // Keys shared by every screen: number keys jump straight to a section, Escape goes back.
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || isTyping(e.target)) return
      const n = Number(e.key)
      if (Number.isInteger(n) && n >= 1 && n <= MENU.length) {
        e.preventDefault()
        go(MENU[n - 1]!.id)
      } else if (intended.current && (e.key === 'Escape' || e.key === 'Backspace')) {
        e.preventDefault()
        go(null)
      }
    }
    window.addEventListener('keydown', down)
    return () => window.removeEventListener('keydown', down)
  }, [go])

  const store = useGameStore()
  const explore = () => (store.worldLoaded ? store.exitRecruiter() : store.start())

  return (
    <div
      className={`rmenu ${screen ? 'rmenu--screen' : ''} ${fallback ? 'rmenu--fallback' : ''}`}
      data-reduce-motion={reduce || undefined}
      onContextMenu={(e) => {
        if (!intended.current) return
        e.preventDefault()
        go(null)
      }}
    >
      <div className="rbg" aria-hidden="true">
        <div className="rbg__dots" />
        <div className="rbg__slab"><div className="rbg__slab-in" /></div>
        <div className="rbg__stripe" />
      </div>

      <header className="rbar">
        <h1 className="rbar__logo">
          <span aria-hidden="true" className="rbar__name">GATTA</span>
          <span aria-hidden="true" className="rbar__mode">Mode recruteur</span>
          <span className="sr-only-text">Mouhamadou Gatta Ba, portfolio : mode recruteur</span>
        </h1>
        <div className="rbar__actions">
          {!fallback && <button type="button" className="rbtn rbtn--cream" onClick={explore}>Explorer en 3D</button>}
          <button type="button" className="rbtn rbtn--ghost" onClick={() => { playSfx('uiConfirm'); setOptions(true) }}>Options</button>
          {!fallback && <button type="button" className="rbtn rbtn--ghost" onClick={store.exitRecruiter}>Accueil</button>}
        </div>
      </header>

      <main className="rmain">
        {screen === null && (
          <MenuScreen manager={manager} index={index} onSelect={setIndex} onOpen={(i) => go(MENU[i]!.id)} />
        )}
        {screen === 'projects' && <ProjectsScreen manager={manager} onBack={() => go(null)} />}
        {screen !== null && screen !== 'projects' && <SectionScreen key={screen} id={screen} manager={manager} onBack={() => go(null)} />}
      </main>

      <CtaDock />

      {options && <OptionsDialog onClose={closeOptions} />}

      <div ref={wipe} className="rwipe" aria-hidden="true">
        {Array.from({ length: BANDS }, (_, i) => <div key={i} className="rwipe__band" style={{ '--i': i } as React.CSSProperties} />)}
      </div>
    </div>
  )
}
