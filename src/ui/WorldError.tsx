import { Component, useEffect, useRef, type ReactNode } from 'react'

/**
 * Catches a 3D world that cannot start: its code failed to download (React.lazy keeps the rejection), or
 * the world threw while starting (WebGL, physics). Without it the error reaches the root and the whole
 * page goes blank.
 */
export class WorldBoundary extends Component<{ onError: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch(error: unknown) {
    console.error('[world] the 3D district could not start', error)
    this.props.onError()
  }

  render() {
    return this.state.failed ? null : this.props.children
  }
}

/** What the visitor sees instead: try again, or read everything in recruiter mode. */
export function WorldError({ onRetry, onRecruiter }: { onRetry: () => void; onRecruiter: () => void }) {
  const retry = useRef<HTMLButtonElement>(null)
  useEffect(() => retry.current?.focus(), [])
  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="world-error-title"
      aria-describedby="world-error-text"
      className="fixed inset-0 z-40 overflow-hidden bg-ink"
    >
      <div aria-hidden className="absolute -left-20 top-[38%] h-[22%] w-[130%] -rotate-6 bg-red" />
      <div className="relative flex h-full flex-col items-center justify-center gap-6 px-8 text-center">
        <h2 id="world-error-title" className="-skew-x-12 font-display text-[clamp(2rem,5vw,3.75rem)] font-extrabold uppercase italic leading-none text-cream">
          Le quartier 3D n'a pas pu se charger
        </h2>
        <p id="world-error-text" className="max-w-xl bg-ink px-4 py-3 font-mono text-sm uppercase tracking-[0.15em] text-cream">
          La connexion a peut-être coupé, ou le navigateur n'a pas pu démarrer la 3D. Tout le contenu reste lisible en mode recruteur.
        </p>
        <div className="flex flex-wrap justify-center gap-4">
          <button
            ref={retry}
            type="button"
            onClick={onRetry}
            className="-skew-x-12 border-2 border-cream bg-yellow px-6 py-3 font-display text-xl font-extrabold uppercase italic text-ink focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-cream"
          >
            Réessayer
          </button>
          <button
            type="button"
            onClick={onRecruiter}
            className="-skew-x-12 border-2 border-cream bg-ink px-6 py-3 font-display text-xl font-extrabold uppercase italic text-cream focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-cream"
          >
            Mode recruteur
          </button>
        </div>
      </div>
    </div>
  )
}
