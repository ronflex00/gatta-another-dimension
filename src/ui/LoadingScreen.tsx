import { loadingProgress, loadingStep, useLoading } from '../store/useLoading'
import { useSettings } from '../store/useSettings'

/**
 * Shown from the click on « Explorer le quartier » until the world is drawn. The bar follows what is
 * measured: the bytes of the world's code and of the avatar as they arrive, then the physics and the first
 * frames (store/useLoading).
 */
export function LoadingScreen() {
  const percent = useLoading((s) => Math.floor(loadingProgress(s) * 100))
  const step = useLoading(loadingStep)
  const reduce = useSettings((s) => s.reduceMotion)
  return (
    <div className="fixed inset-0 z-30 overflow-hidden bg-ink" data-reduce-motion={reduce || undefined}>
      {/* screen readers hear each step once; the percent stays on the progress bar */}
      <p role="status" className="sr-only">Chargement du quartier : {step}</p>
      <div aria-hidden className="absolute -left-20 top-[38%] h-[22%] w-[130%] -rotate-6 bg-red" />
      <div className="relative flex h-full flex-col items-center justify-center gap-8 px-8">
        <p id="loading-title" className="-skew-x-12 font-display text-[clamp(2.5rem,6vw,4.5rem)] font-extrabold uppercase italic leading-none text-cream">
          Chargement du quartier
        </p>
        <div className="w-[min(32rem,80vw)] -skew-x-12">
          <div
            role="progressbar"
            aria-labelledby="loading-title"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
            aria-valuetext={`${percent} %, ${step}`}
            className="h-5 border-2 border-cream bg-ink"
          >
            <div
              className="h-full origin-left bg-yellow transition-transform duration-150 ease-out motion-reduce:transition-none"
              style={{ transform: `scaleX(${percent / 100})` }}
            />
          </div>
          <div className="mt-3 flex justify-between font-mono text-sm uppercase tracking-[0.2em] text-cream">
            <span>{step}</span>
            <span>{percent} %</span>
          </div>
        </div>
      </div>
    </div>
  )
}
