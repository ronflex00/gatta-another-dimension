import type { MoveIntent } from '../input/keymap'

export const WALK_SPEED = 2.0 // m/s, the mocap brisk walk at its natural rate
export const RUN_SPEED = 4.6 // m/s, the mocap run played ~1.1x
export const ACCEL_RATE = 6 // exponential rate toward a faster target velocity (~0.5 s to full speed)
export const DECEL_RATE = 8 // exponential rate when slowing down or stopping
export const TURN_RATE = 9 // exponential rate for the avatar facing
export const GRAVITY = 20 // m/s²

export interface Vec2 {
  x: number
  z: number
}

/** 1 - e^(-rate·dt): frame-rate independent smoothing factor. */
export function dampFactor(rate: number, dt: number): number {
  return 1 - Math.exp(-rate * dt)
}

/**
 * Desired horizontal velocity relative to the camera. The camera offset from the target is
 * (sin yaw, ·, cos yaw), so ground forward is (-sin yaw, -cos yaw) and right is (cos yaw, -sin yaw).
 */
export function desiredVelocity(intent: MoveIntent, cameraYaw: number): Vec2 {
  const s = Math.sin(cameraYaw)
  const c = Math.cos(cameraYaw)
  const x = -s * intent.forward + c * intent.right
  const z = -c * intent.forward - s * intent.right
  const len = Math.hypot(x, z)
  if (len < 1e-6) return { x: 0, z: 0 }
  const speed = intent.run ? RUN_SPEED : WALK_SPEED
  return { x: (x / len) * speed, z: (z / len) * speed }
}

/** Eases the velocity toward the target: progressive start, slightly quicker stop. */
export function approachVelocity(current: Vec2, target: Vec2, dt: number, rate?: number): Vec2 {
  const slowing = Math.hypot(target.x, target.z) < Math.hypot(current.x, current.z)
  const t = dampFactor(rate ?? (slowing ? DECEL_RATE : ACCEL_RATE), dt)
  return { x: current.x + (target.x - current.x) * t, z: current.z + (target.z - current.z) * t }
}

/** Yaw for an avatar that faces +Z at rotation 0. */
export function facingYaw(v: Vec2): number {
  return Math.atan2(v.x, v.z)
}

/** Damps toward the target angle along the shortest arc. */
export function dampAngle(current: number, target: number, rate: number, dt: number): number {
  const TAU = Math.PI * 2
  let delta = (target - current) % TAU
  if (delta > Math.PI) delta -= TAU
  if (delta < -Math.PI) delta += TAU
  return current + delta * dampFactor(rate, dt)
}
