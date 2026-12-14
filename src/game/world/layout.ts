import { sections, type SectionId } from '../../data/portfolio'
import type { Zone } from '../interaction/zones'

/** Placeholder layout for the foundation: one landmark per section around a central plaza. */
export const PLAZA_RADIUS = 12
export const LANDMARK_FRONT = 1.7 // interaction point distance in front of a landmark

export interface Landmark {
  id: SectionId
  x: number
  z: number
  /** Yaw so the landmark faces the plaza centre. */
  yaw: number
}

export const landmarks: readonly Landmark[] = sections.map((s, i) => {
  const a = (i / sections.length) * Math.PI * 2 + Math.PI / 8
  const x = Math.sin(a) * PLAZA_RADIUS
  const z = Math.cos(a) * PLAZA_RADIUS
  return { id: s.id, x, z, yaw: Math.atan2(-x, -z) }
})

export const zones: readonly Zone[] = landmarks.map((l) => {
  const d = Math.hypot(l.x, l.z)
  return { id: l.id, x: l.x - (l.x / d) * LANDMARK_FRONT, z: l.z - (l.z / d) * LANDMARK_FRONT }
})
