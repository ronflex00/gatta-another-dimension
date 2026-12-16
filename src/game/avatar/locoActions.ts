import type { AnimationAction } from 'three'
import type { Locomotion } from './characterConfig'

/**
 * (Re)starts the three locomotion loops. They always play; the blend tree sets their weights each
 * frame and drives Walk and Run from one shared phase (timeScale 0, time set by hand).
 * Called on every mount: a remount (React StrictMode in dev) follows a stopAllAction().
 */
export function startLocomotion(loco: Record<Locomotion, AnimationAction>) {
  for (const a of Object.values(loco)) a.reset().play()
  loco.Idle.timeScale = 1
  loco.Walk.timeScale = 0
  loco.Run.timeScale = 0
}
