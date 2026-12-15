import type { SectionId } from '../../data/portfolio'

/** What an E prompt leads to: a portfolio section, or the court's ball (mini-game in Phase 5). */
export type InteractId = SectionId | 'ball'

export interface Zone {
  id: InteractId
  /** Unique key when a section has more than one prompt (defaults to the id). */
  key?: string
  x: number
  z: number
}

export const INTERACT_RADIUS = 2.6

/** Closest zone within radius, or null. */
export function nearestZone(px: number, pz: number, zones: readonly Zone[], radius = INTERACT_RADIUS): InteractId | null {
  let best: InteractId | null = null
  let bestD = radius
  for (const z of zones) {
    const d = Math.hypot(z.x - px, z.z - pz)
    if (d <= bestD) {
      bestD = d
      best = z.id
    }
  }
  return best
}
