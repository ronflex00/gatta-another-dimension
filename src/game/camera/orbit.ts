import { dampFactor } from '../player/movement'

export const PITCH_MIN = -0.35 // rad: slightly below the shoulders
export const PITCH_MAX = 1.15 // rad: high, never over the top
export const ZOOM_MIN = 2.6 // m
export const ZOOM_MAX = 9 // m
export const MOUSE_SENSITIVITY = 0.0025 // rad per pixel
export const ZOOM_STEP = 0.004 // m per wheel delta unit
export const CAMERA_MARGIN = 0.25 // m kept between the camera and a wall
export const CAMERA_MIN_DISTANCE = 0.6 // m
export const CAMERA_EASE_OUT_RATE = 4

export interface OrbitState {
  yaw: number
  pitch: number
  distance: number
}

export const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))

export interface LookOptions {
  /** Multiplier of MOUSE_SENSITIVITY (the options screen). */
  sensitivity?: number
  invertY?: boolean
}

export function applyLook(s: OrbitState, dx: number, dy: number, { sensitivity = 1, invertY = false }: LookOptions = {}): OrbitState {
  const sens = MOUSE_SENSITIVITY * sensitivity
  return { ...s, yaw: s.yaw - dx * sens, pitch: clamp(s.pitch + (invertY ? -dy : dy) * sens, PITCH_MIN, PITCH_MAX) }
}

export function applyZoom(s: OrbitState, wheelDelta: number): OrbitState {
  return { ...s, distance: clamp(s.distance + wheelDelta * ZOOM_STEP, ZOOM_MIN, ZOOM_MAX) }
}

/** Camera offset from the look target. */
export function orbitOffset(yaw: number, pitch: number, distance: number): [number, number, number] {
  const c = Math.cos(pitch)
  return [Math.sin(yaw) * c * distance, Math.sin(pitch) * distance, Math.cos(yaw) * c * distance]
}

/**
 * Spring-arm behaviour: snap in front of an obstacle at once (never show the inside of a
 * wall), ease back out when it clears.
 */
export function resolveCameraDistance(wanted: number, hitDistance: number | null, current: number, dt: number): number {
  const limit = hitDistance === null ? wanted : Math.min(wanted, hitDistance - CAMERA_MARGIN)
  const target = Math.max(CAMERA_MIN_DISTANCE, limit)
  if (target <= current) return target
  return current + (target - current) * dampFactor(CAMERA_EASE_OUT_RATE, dt)
}

/** Shared orbit state, written by mouse handlers, read by the camera and the movement step. */
export const orbit: OrbitState = { yaw: 0, pitch: 0.32, distance: 5.2 }

export const FOLLOW_RATE = 14
/** Beyond this gap (m) the target was teleported: cut instead of sliding across the level. */
export const TELEPORT_SNAP_DISTANCE = 4

export function followFactor(gap: number, dt: number): number {
  return gap > TELEPORT_SNAP_DISTANCE ? 1 : dampFactor(FOLLOW_RATE, dt)
}
