import gsap from 'gsap'
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { motion } from '../../design/tokens'
import { MAX_SCORE, SHOT_COUNT, type ShotsState } from '../../game/minigame/fiveShots'
import { shotRuntime } from '../../game/minigame/runtime'
import { SHOT, SPOTS, gaugeAt, inPerfectZone } from '../../game/minigame/shot'
import { useShots } from '../../game/minigame/useShots'
import { useGameStore } from '../../store/useGameStore'
import { useSettings } from '../../store/useSettings'
import { SlabMenu } from '../menu/SlabMenu'
import { motionAllowed } from '../motion'
import '../frame.css'
import { useFocusTrap } from '../useFocusTrap'

const INTRO_STATIC = 1100 // ms, when motion is reduced

/** Press (mouse button or Space) charges, release shoots; the cursor aims. */
function useShotInput() {
  useEffect(() => {
    const inUi = (t: EventTarget | null) => t instanceof Element && !!t.closest('[data-shots-ui]')
    const press = () => {
      const { game, dispatch } = useShots.getState()
      if (game.step !== 'ready') return
      shotRuntime.chargeStart = performance.now()
      shotRuntime.gauge = 0
      dispatch({ type: 'charge' })
    }
    const release = () => {
      const { game, dispatch } = useShots.getState()
      if (game.step !== 'charging' || shotRuntime.chargeStart < 0) return
      const gauge = gaugeAt((performance.now() - shotRuntime.chargeStart) / 1000)
      shotRuntime.gauge = gauge
      dispatch({ type: 'release', gauge })
    }
    const down = (e: PointerEvent) => {
      if (e.button === 0 && !inUi(e.target)) press()
    }
    const up = (e: PointerEvent) => {
      if (e.button === 0) release()
    }
    const move = (e: PointerEvent) => {
      shotRuntime.cursor.x = (e.clientX / window.innerWidth) * 2 - 1
      shotRuntime.cursor.y = -((e.clientY / window.innerHeight) * 2 - 1)
    }
    const keyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !e.repeat && !inUi(e.target)) {
        e.preventDefault()
        press()
      }
    }
    const keyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') release()
    }
    window.addEventListener('pointerdown', down)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointermove', move)
    window.addEventListener('keydown', keyDown)
    window.addEventListener('keyup', keyUp)
    return () => {
      window.removeEventListener('pointerdown', down)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('keydown', keyDown)
      window.removeEventListener('keyup', keyUp)
    }
  }, [])
}

/** Full-screen "5 SHOTS CHALLENGE" sweep, then the game starts. */
function IntroSweep() {
  const root = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const done = () => useShots.getState().dispatch({ type: 'introDone' })
    if (!motionAllowed() || !root.current) {
      const id = window.setTimeout(done, INTRO_STATIC)
      return () => window.clearTimeout(id)
    }
    const ctx = gsap.context(() => {
      gsap.timeline({ defaults: { ease: motion.easeOut }, onComplete: done })
        .from('[data-anim=panel]', { xPercent: -130, duration: motion.base, stagger: 0.07 })
        .from('[data-anim=word]', { scale: 1.8, opacity: 0, rotate: -6, duration: motion.base, ease: motion.punch, stagger: 0.08 }, '-=0.1')
        .from('[data-anim=rule]', { y: 20, opacity: 0, duration: motion.snap }, '-=0.15')
        .to({}, { duration: 0.85 })
        .to('[data-anim=panel]', { xPercent: 130, duration: motion.base, ease: motion.easeIn, stagger: 0.05 })
        .to('[data-anim=words]', { opacity: 0, duration: motion.snap }, '<')
    }, root)
    return () => ctx.revert()
  }, [])
  return (
    <div ref={root} className="absolute inset-0 overflow-hidden" aria-hidden>
      <div data-anim="panel" className="absolute -left-[10%] top-[26%] h-[30%] w-[120%] -rotate-6 bg-red" />
      <div data-anim="panel" className="absolute -left-[10%] top-[50%] h-[16%] w-[120%] -rotate-6 bg-ink" />
      <div data-anim="panel" className="absolute -left-[10%] top-[64%] h-3 w-[120%] -rotate-6 bg-yellow" />
      <div data-anim="words" className="absolute inset-0 flex flex-col items-center justify-center">
        <p className="-rotate-6 text-center font-display font-extrabold uppercase italic leading-[0.82]">
          <span data-anim="word" className="block text-[clamp(4rem,12vw,10rem)] text-cream">5 Shots</span>
          <span data-anim="word" className="block text-[clamp(2rem,6vw,5rem)] text-yellow">Challenge</span>
        </p>
        <p data-anim="rule" className="mt-10 -rotate-6 bg-ink px-3 py-1 font-mono text-sm text-cream">
          5 tirs · 5 positions · 2 pts le panier, 3 derrière l’arc
        </p>
      </div>
    </div>
  )
}

/** Horizontal power gauge; the fill is driven every frame from shotRuntime (no re-render). */
function Gauge({ charging }: { charging: boolean }) {
  const fill = useRef<HTMLDivElement>(null)
  const meter = useRef<HTMLDivElement>(null)
  const tag = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    let raf = 0
    const tick = () => {
      const g = charging ? shotRuntime.gauge : 0
      if (fill.current) fill.current.style.transform = `scaleX(${g})`
      const perfect = charging && inPerfectZone(g)
      meter.current?.setAttribute('aria-valuenow', g.toFixed(2))
      if (meter.current) meter.current.dataset.perfect = perfect ? 'true' : 'false'
      if (tag.current) tag.current.style.opacity = perfect ? '1' : '0'
      raf = requestAnimationFrame(tick)
    }
    tick()
    return () => cancelAnimationFrame(raf)
  }, [charging])
  const { from, to } = SHOT.perfect
  return (
    // lower right: the shooting camera frames the whole shooter left of centre, feet near the bottom
    <div className="absolute bottom-16 right-[6vw] w-[min(380px,42vw)]">
      <div className="mb-1 flex items-end justify-between font-mono text-[11px] uppercase text-cream/85">
        <span>Puissance</span>
        <span ref={tag} className="-skew-x-12 bg-yellow px-2 font-display text-base font-extrabold italic text-ink opacity-0">Parfait</span>
      </div>
      <div
        ref={meter}
        role="meter"
        aria-label="Puissance du tir"
        aria-valuemin={0}
        aria-valuemax={1}
        aria-valuenow={0}
        className="relative h-6 -skew-x-12 overflow-hidden border-2 border-cream bg-ink/80 data-[perfect=true]:border-yellow"
      >
        <div
          data-testid="perfect-zone"
          className="absolute inset-y-0 bg-yellow/35 outline outline-2 -outline-offset-2 outline-yellow"
          style={{ left: `${from * 100}%`, width: `${(to - from) * 100}%` }}
        />
        <div ref={fill} className="absolute inset-0 origin-left bg-red" style={{ transform: 'scaleX(0)', mixBlendMode: 'screen' }} />
      </div>
      <p className="mt-2 text-center font-mono text-[11px] text-cream/85">
        Vise le panier à la souris · maintiens le clic (ou Espace) · relâche dans la zone jaune
      </p>
    </div>
  )
}

const FEEDBACK = {
  swish: { text: 'Swish !', className: 'bg-yellow text-ink text-[clamp(3.5rem,9vw,7rem)]' },
  rim: { text: 'Panier', className: 'bg-cream text-ink text-[clamp(2rem,5vw,3.5rem)]' },
  miss: { text: 'Raté', className: 'bg-ink/85 text-cream/90 text-[clamp(2rem,5vw,3.5rem)]' },
} as const

function FeedbackPop({ game }: { game: ShotsState }) {
  const root = useRef<HTMLDivElement>(null)
  const fb = game.feedback
  useLayoutEffect(() => {
    if (!fb || !motionAllowed() || !root.current) return
    const ctx = gsap.context(() => {
      if (fb.kind === 'swish') {
        gsap.from(root.current, { scale: 2.4, rotate: -12, opacity: 0, duration: motion.base, ease: motion.punch })
        gsap.from('[data-anim=pts]', { y: 40, opacity: 0, duration: motion.snap, delay: 0.12, ease: motion.punch })
      } else if (fb.kind === 'rim') {
        gsap.from(root.current, { y: 24, opacity: 0, duration: motion.snap, ease: motion.easeOut })
      } else {
        gsap.from(root.current, { opacity: 0, duration: motion.snap })
      }
    }, root)
    return () => ctx.revert()
  }, [fb, game.results.length])
  if (!fb) return null
  const f = FEEDBACK[fb.kind]
  return (
    <div className="absolute left-1/2 top-[30%] -translate-x-1/2">
      <div ref={root} role="status" className="flex -rotate-6 items-stretch">
        <span className={`slab px-6 py-1 pr-10 font-display font-extrabold uppercase italic leading-none ${f.className}`}>{f.text}</span>
        {fb.points > 0 && (
          <span data-anim="pts" className="flex items-center bg-red px-4 font-display text-[clamp(2rem,5vw,4rem)] font-extrabold italic text-cream">
            +{fb.points}
          </span>
        )}
      </div>
    </div>
  )
}

function Results({ game }: { game: ShotsState }) {
  const root = useRef<HTMLDivElement>(null)
  const dispatch = useShots((s) => s.dispatch)
  const exit = useGameStore((s) => s.exitMinigame)
  const reduce = useSettings((s) => s.reduceMotion)
  useFocusTrap(root)
  const made = game.results.filter((r) => r.made).length
  const entries = useMemo(() => [
    { label: 'Rejouer', run: () => dispatch({ type: 'replay' }) },
    { label: 'Retour en ville', run: exit },
  ], [dispatch, exit])
  return (
    <div data-shots-ui ref={root} role="dialog" aria-modal="true" aria-label="Résultat" className="uframe ures pointer-events-auto cursor-auto" data-reduce-motion={reduce || undefined}>
      <div className="ubg" aria-hidden="true">
        <div className="ubg__dots" />
        <div className="ubg__slab" />
        <div className="ubg__stripe" />
      </div>
      <div className="ugrid">
        <div>
          <p className="ures__kicker">5 Shots Challenge · résultat</p>
          <p className="ures__score">
            <span className="ures__num">{game.score}</span>
            <span className="ures__pts">pts</span>
          </p>
          <p className="ures__made">{made}/{SHOT_COUNT} paniers · max {MAX_SCORE} pts</p>
          <p className="ures__best">
            Record : {game.best} pts
            {game.newBest && <span className="ures__new">Nouveau record !</span>}
          </p>
          <SlabMenu label="Suite" entries={entries} />
        </div>
        <section className="ucard" aria-labelledby="ures-shots">
          <h3 id="ures-shots" className="ucard__title">Tirs</h3>
          <ol className="ures__shots" aria-label="Tirs">
            {game.results.map((r, i) => (
              <li key={i} className={r.made ? 'is-made' : ''}>
                <span className="ures__spot">{SPOTS[i]?.label ?? r.spot}</span>
                <span className="ures__res">{r.made ? `+${r.points}` : 'raté'}</span>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </div>
  )
}

/** Cursor reticle: the cursor aims; it is drawn as a crosshair while shooting. */
function Reticle() {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const move = (e: PointerEvent) => {
      if (ref.current) ref.current.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`
    }
    window.addEventListener('pointermove', move)
    return () => window.removeEventListener('pointermove', move)
  }, [])
  return (
    <div ref={ref} aria-hidden className="absolute left-0 top-0" style={{ transform: `translate(50vw, 50vh)` }}>
      <div className="-ml-4 -mt-4 h-8 w-8 rounded-full border-2 border-yellow shadow-[0_0_0_2px_rgba(17,17,22,0.7)]" />
      <div className="absolute -left-[1px] -top-[1px] h-[2px] w-[2px] bg-yellow" />
    </div>
  )
}

export function ShotsHud() {
  const game = useShots((s) => s.game)
  const muted = useSettings((s) => s.muted)
  const toggleMute = useSettings((s) => s.toggleMute)
  useShotInput()

  const aiming = game.step === 'ready' || game.step === 'charging'
  return (
    <div className="pointer-events-none fixed inset-0 z-20 select-none" style={{ cursor: game.step === 'done' ? 'auto' : 'none' }}>
      {game.step === 'intro' && <IntroSweep />}

      <div className="absolute left-6 top-5 flex items-center gap-2">
        <kbd className="bg-cream px-2 py-1 font-mono text-xs font-medium text-ink">Échap</kbd>
        <span className="-skew-x-12 bg-ink/80 px-3 py-1 font-mono text-xs uppercase text-cream">Échap pour quitter</span>
      </div>

      <div className="absolute left-1/2 top-4 flex -translate-x-1/2 items-stretch">
        <span className="slab-l flex items-center bg-red pl-6 pr-3 font-display text-xl font-extrabold uppercase italic text-cream">5 Shots</span>
        <span className="flex items-center gap-2 bg-ink/85 px-4 py-1">
          <span className="font-mono text-[11px] uppercase text-cream/80">Score</span>
          <span aria-label="Score" className="font-display text-3xl font-extrabold italic text-yellow">{game.score}</span>
        </span>
        <span className="slab flex items-center gap-2 bg-ink/85 py-1 pl-2 pr-8">
          <span className="font-mono text-[11px] uppercase text-cream/80">Tirs</span>
          <span aria-label="Tirs restants" className="font-display text-3xl font-extrabold italic text-cream">{game.shotsLeft}</span>
          <span className="flex gap-1" aria-hidden>
            {SPOTS.map((s, i) => {
              const r = game.results[i]
              return <span key={s.id} className={`h-3 w-5 -skew-x-12 ${r ? (r.made ? 'bg-yellow' : 'bg-cream/25') : 'border border-cream/70'}`} />
            })}
          </span>
        </span>
      </div>

      {game.step !== 'done' && game.step !== 'intro' && (
        <p className="absolute left-1/2 top-[4.5rem] -translate-x-1/2 -skew-x-12 bg-cream px-3 font-display text-lg font-bold uppercase italic text-ink">
          {game.spot.label} · {game.spot.points} pts
        </p>
      )}

      <div data-shots-ui className="pointer-events-auto absolute right-6 top-5">
        <button onClick={toggleMute} aria-pressed={muted} className="-skew-x-12 bg-cream px-3 py-1 font-mono text-xs font-medium uppercase text-ink hover:bg-yellow">
          Son : {muted ? 'coupé' : 'on'} · M
        </button>
      </div>

      {aiming && <Gauge charging={game.step === 'charging'} />}
      {game.step === 'feedback' && <FeedbackPop game={game} />}
      {game.step === 'done' && <Results game={game} />}
      {game.step !== 'done' && <Reticle />}
    </div>
  )
}
