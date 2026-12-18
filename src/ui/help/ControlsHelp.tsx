import { useEffect } from 'react'
import { useHelp } from '../../store/useHelp'
import { useSettings } from '../../store/useSettings'
import { CONTROLS } from '../controls'
import './help.css'

/**
 * The controls, on a card in the street on the first visit (and when asked for again from the pause).
 * Not modal: the player can already walk while reading it. « C'est parti » or Enter puts it away for good;
 * Enter is caught on the window, so the card never takes the focus from the world.
 */
export function ControlsHelp() {
  const open = useHelp((s) => s.open)
  const dismiss = useHelp((s) => s.dismiss)
  const reduce = useSettings((s) => s.reduceMotion)

  useEffect(() => {
    if (!open) return
    const key = (e: KeyboardEvent) => {
      if (e.code !== 'Enter' && e.code !== 'NumpadEnter') return
      if (e.target instanceof HTMLElement && e.target.closest('button, a, input, select, textarea')) return
      e.preventDefault()
      dismiss()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [open, dismiss])

  if (!open) return null
  return (
    <section className="uhelp ucard" aria-labelledby="help-title" data-reduce-motion={reduce || undefined}>
      <p className="uhelp__kicker">Première visite</p>
      <h2 id="help-title" className="ucard__title">Commandes</h2>
      <ul className="ukeys" aria-label="Commandes">
        {CONTROLS.map(([k, what]) => (
          <li key={k}><kbd>{k}</kbd> <span>{what}</span></li>
        ))}
      </ul>
      <p className="uhelp__goal">
        Approche-toi d’un bâtiment et appuie sur <kbd>E</kbd> pour ouvrir sa section. Au terrain, le ballon lance 5 SHOTS.
      </p>
      <button type="button" className="rbtn rbtn--ghost uhelp__ok" onClick={dismiss}>
        C’est parti <kbd>Entrée</kbd>
      </button>
    </section>
  )
}
