import { useEffect, useId, useLayoutEffect, useMemo, useRef } from 'react'
import { playSfx } from '../../audio/sfx'
import type { QualityMode } from '../../game/render/quality'
import { SENSITIVITY_RANGE, useSettings } from '../../store/useSettings'
import { buildEnter } from '../menu/choreo'
import { TransitionManager } from '../menu/transitions'
import { motionAllowed } from '../motion'
import { RansomTitle } from '../recruiter/RansomTitle'
import { useFocusTrap } from '../useFocusTrap'
import '../frame.css'

const QUALITIES: readonly [QualityMode, string][] = [['auto', 'Auto'], ['high', 'Haute'], ['low', 'Basse']]
const pct = (v: number) => Math.round(v * 100)

function Slider({ label, value, min, max, step, onChange }: { label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void }) {
  const id = useId()
  return (
    <div className="uopt">
      <label htmlFor={id} className="uopt__label">{label}</label>
      <input id={id} type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
      <output htmlFor={id} className="uopt__value">{value} %</output>
    </div>
  )
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (on: boolean) => void }) {
  return (
    <label className="uopt uopt--check">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="uopt__label">{label}</span>
    </label>
  )
}

/**
 * Options (quality, sound, camera, motion), opened from the pause menu and from recruiter mode.
 * Every control is a native, labelled input; changes apply and persist at once. While open it keeps
 * the keyboard to itself: keydown is stopped at the window in the capture phase (native controls
 * still react), so the game's and the menus' shortcuts never fire behind it. Escape closes it.
 */
export function OptionsDialog({ onClose }: { onClose: () => void }) {
  const root = useRef<HTMLDivElement>(null)
  const manager = useMemo(() => new TransitionManager(), [])
  const s = useSettings()
  const qualityLabel = useId()
  useFocusTrap(root)

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === 'Tab') return
      e.stopPropagation()
      if (e.key === 'Escape' && !e.repeat) {
        e.preventDefault()
        playSfx('uiBack')
        onClose()
      }
    }
    window.addEventListener('keydown', down, true)
    return () => window.removeEventListener('keydown', down, true)
  }, [onClose])

  useEffect(() => () => manager.killAll(), [manager])
  useLayoutEffect(() => {
    const el = root.current
    if (el) manager.run('enter', (tl) => buildEnter(tl, Array.from(el.querySelectorAll('[data-piece]')), motionAllowed()))
  }, [manager])

  return (
    <div ref={root} role="dialog" aria-modal="true" aria-labelledby="options-title" className="uframe ufull uopts" data-reduce-motion={s.reduceMotion || undefined}>
      <div className="ubg" aria-hidden="true">
        <div className="ubg__dots" />
        <div className="ubg__slab" />
      </div>
      <div className="uopts__wrap">
        <header className="uopts__head">
          <button type="button" className="rback" onClick={() => { playSfx('uiBack'); onClose() }} data-piece>
            <span aria-hidden="true" className="rback__arrow">←</span> Retour <kbd>Échap</kbd>
          </button>
          <div data-piece>
            <RansomTitle as="h2" id="options-title" text="Options" className="ugrid__title" />
          </div>
        </header>

        <div className="uopts__grid">
          <section className="ucard" aria-labelledby="opt-image" data-piece>
            <h3 id="opt-image" className="ucard__title">Image</h3>
            <div className="uopt">
              <span id={qualityLabel} className="uopt__label">Qualité</span>
              <div role="radiogroup" aria-labelledby={qualityLabel} className="uopt__radios">
                {QUALITIES.map(([mode, label]) => (
                  <label key={mode} className="uopt__radio">
                    <input type="radio" name="quality" value={mode} checked={s.qualityMode === mode} onChange={() => s.setQualityMode(mode)} />
                    <span>{label}</span>
                  </label>
                ))}
              </div>
            </div>
            <Toggle label="Réduire les animations" checked={s.reduceMotion} onChange={s.setReduceMotion} />
          </section>

          <section className="ucard" aria-labelledby="opt-sound" data-piece>
            <h3 id="opt-sound" className="ucard__title">Son</h3>
            <Slider label="Volume général" value={pct(s.masterVolume)} min={0} max={100} step={5} onChange={(v) => s.setVolume('master', v / 100)} />
            <Slider label="Effets sonores" value={pct(s.sfxVolume)} min={0} max={100} step={5} onChange={(v) => s.setVolume('sfx', v / 100)} />
            <Slider label="Musique" value={pct(s.musicVolume)} min={0} max={100} step={5} onChange={(v) => s.setVolume('music', v / 100)} />
            <Toggle label="Couper le son (M)" checked={s.muted} onChange={(on) => on !== s.muted && s.toggleMute()} />
          </section>

          <section className="ucard" aria-labelledby="opt-camera" data-piece>
            <h3 id="opt-camera" className="ucard__title">Caméra</h3>
            <Slider
              label="Sensibilité de la souris"
              value={pct(s.sensitivity)}
              min={pct(SENSITIVITY_RANGE[0])}
              max={pct(SENSITIVITY_RANGE[1])}
              step={5}
              onChange={(v) => s.setSensitivity(v / 100)}
            />
            <Toggle label="Inverser l'axe vertical" checked={s.invertY} onChange={s.setInvertY} />
          </section>
        </div>

        <p className="uopts__foot" data-piece>
          <button type="button" className="rbtn rbtn--ghost" onClick={() => { playSfx('uiConfirm'); s.resetAll() }}>Réglages par défaut</button>
          <span className="uopts__note">Les réglages sont enregistrés dans ce navigateur.</span>
        </p>
      </div>
    </div>
  )
}
