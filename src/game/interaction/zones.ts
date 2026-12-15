import type { SectionId } from '../../data/portfolio'

export interface Zone {
  id: SectionId
  /** Unique key when a section has more than one prompt (defaults to the id). */
  key?: string
  x: number
  z: number
}

export const INTERACT_RADIUS = 2.6

/** Closest zone within radius, or null. */
export function nearestZone(px: number, pz: number, zones: readonly Zone[], radius = INTERACT_RADIUS): SectionId | null {
  let best: SectionId | null = null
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
