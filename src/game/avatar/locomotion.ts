import { AVATAR, type Locomotion } from './characterConfig'

/** Picks the locomotion clip from the achieved ground speed, with hysteresis on each threshold. */
export function selectLocomotion(speed: number, current: Locomotion): Locomotion {
  const t = AVATAR.thresholds
  const moving = speed >= (current === 'Idle' ? t.walkEnter : t.walkExit)
  if (!moving) return 'Idle'
  return speed >= (current === 'Run' ? t.runExit : t.runEnter) ? 'Run' : 'Walk'
}

/** Playback rate that keeps the planted foot still on the ground at this speed. */
export function clipTimeScale(state: Locomotion, speed: number): number {
  if (state === 'Idle') return 1
  const { min, max } = AVATAR.timeScale
  return Math.min(max, Math.max(min, speed / AVATAR.naturalSpeed[state]))
}
