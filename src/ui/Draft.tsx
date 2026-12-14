import type { Status } from '../data/portfolio'

/** Visible marker on content Gatta has not validated yet. */
export function Draft({ status }: { status: Status }) {
  if (status !== 'draft') return null
  return (
    <span className="ml-2 inline-block -skew-x-12 bg-yellow px-1.5 py-0.5 align-middle font-mono text-[10px] font-medium uppercase tracking-wider text-ink">
      À confirmer
    </span>
  )
}
