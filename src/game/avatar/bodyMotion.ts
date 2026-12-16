/**
 * Procedural layers on top of the mocap clips: whole-body lean (acceleration, turns) and head look-at.
 * Avatar space: +Z forward, +X the avatar's left, +Y up.
 */

export const LEAN = {
  /** Forward tilt (rad) per m/s² of forward acceleration. */
  accelGain: 0.018,
  maxPitch: 0.1,
  /** Fraction of the physical bank angle atan(a / g) actually used. */
  bankGain: 0.45,
  maxRoll: 0.16,
  /** Damping rate toward the target tilt. */
  rate: 7,
} as const

export interface Lean {
  pitch: number
  roll: number
}

const clamp = (v: number, m: number) => Math.max(-m, Math.min(m, v))

/**
 * Tilt about the feet. forwardAccel: m/s² along the facing (speeding up > 0). lateralAccel: m/s²
 * towards the avatar's left (+X), i.e. speed × yaw rate in a left turn. Leaning into the turn and
 * forward to accelerate is what keeps a real runner balanced.
 */
export function leanTarget(forwardAccel: number, lateralAccel: number, speed: number): Lean {
  const pitch = clamp(forwardAccel * LEAN.accelGain * Math.min(1, speed / 1.5 + 0.4), LEAN.maxPitch)
  const roll = clamp(-Math.atan(lateralAccel / 9.81) * LEAN.bankGain, LEAN.maxRoll)
  return { pitch: pitch || 0, roll: roll || 0 }
}

export const LOOK = {
  /** Eye height above the feet (m). */
  eyeHeight: 1.66,
  maxYaw: 1.1, // rad (~63°)
  maxPitch: 0.45,
  /** Beyond this yaw the target is behind the shoulder: the head lets go. */
  releaseYaw: 1.9,
  /** Seconds standing still before glancing at the camera. */
  cameraAfter: 2.5,
  /** Share of the turn taken by the neck; the head takes the rest. */
  neckShare: 0.4,
  rate: 4,
} as const

export interface Vec3 {
  x: number
  y: number
  z: number
}

export interface LookAngles {
  yaw: number
  pitch: number
  /** 0..1: how much of the turn to apply (fades out for targets behind). */
  weight: number
}

/** Head yaw (+ = to the avatar's left) and pitch (+ = up) toward a point in avatar space. */
export function lookAngles(p: Vec3): LookAngles {
  const yaw = Math.atan2(p.x, p.z)
  const flat = Math.hypot(p.x, p.z)
  const pitch = Math.atan2(p.y - LOOK.eyeHeight, Math.max(flat, 0.3))
  const a = Math.abs(yaw)
  const weight = a <= LOOK.maxYaw ? 1 : a >= LOOK.releaseYaw ? 0 : 1 - (a - LOOK.maxYaw) / (LOOK.releaseYaw - LOOK.maxYaw)
  return { yaw: clamp(yaw, LOOK.maxYaw), pitch: clamp(pitch, LOOK.maxPitch), weight }
}

export interface LookContext {
  moving: boolean
  idleTime: number
  poi: Vec3 | null
  camera: Vec3
  /** A point ahead along the velocity (anticipates turns: the facing lags the velocity). */
  ahead: Vec3
}

/** Where the head looks, in the same space as the inputs; null = straight ahead. */
export function pickLookTarget(c: LookContext): Vec3 | null {
  if (c.moving) return c.ahead
  if (c.poi) return c.poi
  return c.idleTime >= LOOK.cameraAfter ? c.camera : null
}
