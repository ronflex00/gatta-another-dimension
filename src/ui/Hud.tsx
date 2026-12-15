import { useEffect } from 'react'
import { sectionById } from '../data/portfolio'
import type { InteractId } from '../game/interaction/zones'
import { useGameStore } from '../store/useGameStore'

const promptLabel = (id: InteractId) => (id === 'ball' ? 'Ballon · 5 SHOTS' : sectionById(id).title)

export function Hud() {
  const nearby = useGameStore((s) => s.nearby)
  const pause = useGameStore((s) => s.pause)
  const openRecruiter = useGameStore((s) => s.openRecruiter)
  const note = useGameStore((s) => s.note)
  const clearNote = useGameStore((s) => s.clearNote)

  useEffect(() => {
    if (!note) return
    const id = window.setTimeout(clearNote, 2600)
    return () => window.clearTimeout(id)
  }, [note, clearNote])

  return (
    <div className="pointer-events-none fixed inset-0 z-20 select-none">
      <div className="absolute left-6 top-5 -skew-x-12 bg-ink/80 px-3 py-1 font-display text-lg font-extrabold uppercase italic tracking-wide">
        Gatta <span className="text-red">//</span> Another Dimension
      </div>
      <div className="pointer-events-auto absolute right-6 top-5 flex gap-2">
        <button onClick={openRecruiter} className="-skew-x-12 bg-cream px-3 py-1 font-mono text-xs font-medium uppercase text-ink hover:bg-yellow">
          Mode recruteur
        </button>
        <button onClick={pause} className="-skew-x-12 bg-red px-3 py-1 font-mono text-xs font-medium uppercase text-cream hover:bg-cream hover:text-ink">
          Pause · Échap
        </button>
      </div>
      <p className="absolute bottom-5 left-6 bg-ink/70 px-2 py-1 font-mono text-[11px] text-cream/85">
        ZQSD/WASD · Shift courir · Souris caméra · Molette zoom · Échap pause
      </p>
      {nearby && (
        <div role="status" className="absolute bottom-24 left-1/2 flex -translate-x-1/2 items-stretch">
          <kbd className="flex items-center bg-yellow px-3 font-display text-3xl font-extrabold text-ink">E</kbd>
          <span className="slab bg-ink px-4 py-2 pr-8 font-display text-2xl font-bold uppercase italic text-cream">
            {promptLabel(nearby)}
          </span>
        </div>
      )}
      {note && (
        <p role="status" className="absolute bottom-40 left-1/2 -translate-x-1/2 -skew-x-12 bg-yellow px-4 py-1 font-mono text-sm text-ink">
          {note}
        </p>
      )}
    </div>
  )
}
