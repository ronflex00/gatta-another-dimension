import { useRef } from 'react'
import { useGameStore } from '../store/useGameStore'
import { requestWorldPointerLock } from './pointerLock'
import { useFocusTrap } from './useFocusTrap'

const item = 'slab block w-full bg-cream px-6 py-3 pr-10 text-left font-display text-3xl font-extrabold uppercase text-ink hover:bg-yellow'

export function PauseMenu() {
  const root = useRef<HTMLDivElement>(null)
  const { resume, openRecruiter, toIntro } = useGameStore()
  useFocusTrap(root)

  return (
    <div ref={root} role="dialog" aria-modal="true" aria-label="Pause" className="fixed inset-0 z-30 flex items-center bg-ink/75 px-10 md:px-24">
      <div className="w-full max-w-md space-y-3">
        <p className="font-display text-8xl font-extrabold uppercase italic leading-none text-red">Pause</p>
        <button className={item} onClick={() => { resume(); requestWorldPointerLock() }}>Reprendre</button>
        <button className={item} onClick={openRecruiter}>Mode recruteur</button>
        <button className={item} onClick={toIntro}>Accueil</button>
        <p className="pt-3 font-mono text-xs text-cream/75">Échap pour reprendre</p>
      </div>
    </div>
  )
}
