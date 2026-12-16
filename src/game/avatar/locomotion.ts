import { AVATAR, GAIT, type Locomotion } from './characterConfig'

/** Picks the dominant locomotion state from the achieved ground speed, with hysteresis. */
export function selectLocomotion(speed: number, current: Locomotion): Locomotion {
  const t = AVATAR.thresholds
  const moving = speed >= (current === 'Idle' ? t.walkEnter : t.walkExit)
  if (!moving) return 'Idle'
  return speed >= (current === 'Run' ? t.runExit : t.runEnter) ? 'Run' : 'Walk'
}

export interface Blend {
  idle: number
  walk: number
  run: number
  /** Playback rate of the gait loops (both share one normalised phase). */
  rate: number
  /** Blended loop length (s) at rate 1. */
  cycle: number
}

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/**
 * Speed blend tree. Walk shifts into run between the two clips' natural speeds. The playback rate
 * makes the blended planted foot move at exactly the ground speed:
 *   weight(gait) × natural speed(blend) × rate = speed   (no foot sliding).
 * Below the slowest rate the walk allows, the stride shortens instead: the gait plays at the
 * minimum rate and the idle pose takes the remaining weight.
 */
export function blendForSpeed(speed: number): Blend {
  const r = smooth(GAIT.Walk.speed, GAIT.Run.speed, speed)
  const natural = GAIT.Walk.speed + (GAIT.Run.speed - GAIT.Walk.speed) * r
  const cycle = GAIT.Walk.duration + (GAIT.Run.duration - GAIT.Walk.duration) * r
  const { min, max } = AVATAR.timeScale
  const g = Math.min(1, Math.max(0, speed / (natural * min)))
  const rate = g > 0 ? Math.min(max, Math.max(min, speed / (g * natural))) : 1
  return { idle: 1 - g, walk: g * (1 - r), run: g * r, rate, cycle }
}

/** Advances the shared gait phase (fraction of the cycle, wraps into [0, 1)). */
export function advancePhase(phase: number, b: Blend, dt: number): number {
  if (b.idle >= 1) return phase
  const p = phase + (dt * b.rate) / b.cycle
  return p - Math.floor(p)
}

/** Passing pose of the walk nearest `phase` (cyclic): where a walk starts from standing. */
export function startPhase(phase: number): number {
  const dist = (a: number) => {
    const d = Math.abs(a - phase) % 1
    return Math.min(d, 1 - d)
  }
  return [...GAIT.Walk.passing].sort((a, b) => dist(a) - dist(b))[0] ?? 0
}
