import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useGameStore } from '../store/useGameStore'
import { useSettings } from '../store/useSettings'
import { buildEnter } from './menu/choreo'
import { SlabMenu } from './menu/SlabMenu'
import { TransitionManager } from './menu/transitions'
import { motionAllowed } from './motion'
import { OptionsDialog } from './options/OptionsDialog'
import { requestWorldPointerLock } from './pointerLock'
import { RansomTitle } from './recruiter/RansomTitle'
import { useFocusTrap } from './useFocusTrap'
import './frame.css'

const KEYS: readonly [string, string][] = [
  ['ZQSD · WASD · flèches', 'se déplacer'],
  ['Shift', 'courir'],
  ['Souris', 'tourner la caméra'],
  ['Molette', 'zoom'],
  ['E', 'interagir'],
  ['M', 'couper le son'],
  ['Échap', 'pause'],
]

/**
 * Pause, in the recruiter menu's grammar: the same diagonal list and selection slab (SlabMenu),
 * and the controls on a card. Escape resumes (useGlobalKeys); Options opens the options dialog
 * beside the pause (not inside it, so the two focus traps never overlap).
 */
export function PauseMenu() {
  const root = useRef<HTMLDivElement>(null)
  const manager = useMemo(() => new TransitionManager(), [])
  const { resume, openRecruiter, toIntro } = useGameStore()
  const reduce = useSettings((s) => s.reduceMotion)
  const [options, setOptions] = useState(false)
  const closeOptions = useCallback(() => setOptions(false), [])
  useFocusTrap(root)

  const entries = useMemo(() => [
    { label: 'Reprendre', run: () => { resume(); requestWorldPointerLock() } },
    { label: 'Options', run: () => setOptions(true) },
    { label: 'Mode recruteur', run: openRecruiter },
    { label: 'Accueil', run: toIntro },
  ], [resume, openRecruiter, toIntro])

  useEffect(() => () => manager.killAll(), [manager])
  useLayoutEffect(() => {
    const el = root.current
    if (el) manager.run('enter', (tl) => buildEnter(tl, Array.from(el.querySelectorAll('[data-piece]')), motionAllowed()))
  }, [manager])

  return (
    <>
    <div ref={root} role="dialog" aria-modal="true" aria-labelledby="pause-title" className="uframe ufull" data-reduce-motion={reduce || undefined}>
      <div className="ubg" aria-hidden="true">
        <div className="ubg__dots" />
        <div className="ubg__slab" />
        <div className="ubg__stripe" />
      </div>
      <div className="ugrid">
        <div>
          <div data-piece>
            <RansomTitle as="h2" id="pause-title" text="Pause" className="ugrid__title" />
          </div>
          <SlabMenu label="Menu pause" entries={entries} />
          <p className="ugrid__hint" aria-hidden="true" data-piece>
            <kbd>↑</kbd><kbd>↓</kbd> choisir <kbd>Entrée</kbd> valider <kbd>Échap</kbd> reprendre
          </p>
        </div>
        <section className="ucard" aria-labelledby="pause-keys" data-piece>
          <h3 id="pause-keys" className="ucard__title">Commandes</h3>
          <ul className="ukeys" aria-label="Commandes">
            {KEYS.map(([k, what]) => (
              <li key={k}><kbd>{k}</kbd> <span>{what}</span></li>
            ))}
          </ul>
        </section>
      </div>
    </div>
    {options && <OptionsDialog onClose={closeOptions} />}
    </>
  )
}
