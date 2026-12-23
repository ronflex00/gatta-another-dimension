import { AVATAR_CLIPS } from '../avatar/avatarClips'
import { FLOOR_TOP, HOOP } from '../world/court'
import { DT, GRAVITY, createBall, simulate, type SimResult, type Vec3 } from './ballPhysics'

type Vector3Like = { x: number; y: number; z: number }
const setV = (v: Vector3Like, x: number, y: number, z: number) => { v.x = x; v.y = y; v.z = z }

const deg = Math.PI / 180

/**
 * Shot tuning for 5 SHOTS. Everything that makes the game easier or harder lives here
 * (documented in findings.md, Phase 5):
 * - chargeTime: seconds for the gauge to fill; it then comes back down while held.
 * - perfect: gauge window [from, to] that gives the exact speed (a swish when the aim is right).
 * - spread: how much the speed changes per unit of gauge outside that window.
 * - assist: share of the speed error and of the aim error removed outside the perfect window
 *   (0 = raw, 1 = every shot perfect). Aim errors under aimSnap are cancelled.
 * - entryAngle: how steeply the exact shot drops into the rim; the launch angle follows per spot
 *   (~65° by the key, ~52° from three), like a real shooter's arc.
 */
export const SHOT = {
  chargeTime: 1.0,
  perfect: { from: 0.7, to: 0.86, center: 0.78 },
  spread: 0.5,
  assist: 0.35,
  aimSnap: 1.2 * deg,
  maxAim: 12 * deg,
  entryAngle: 45 * deg,
}

export interface Spot {
  id: string
  label: string
  x: number
  z: number
  points: 2 | 3
}

/** Two spots by the key, two mid-range, one behind the 3-point arc (worth 3). */
export const SPOTS: readonly Spot[] = [
  { id: 'key-left', label: 'Raquette gauche', x: -2.3, z: -77.2, points: 2 },
  { id: 'key-right', label: 'Raquette droite', x: 2.3, z: -76.6, points: 2 },
  { id: 'free-throw', label: 'Lancer franc', x: 0, z: -74.2, points: 2 },
  { id: 'wing', label: 'Aile', x: -3.6, z: -75.2, points: 2 },
  { id: 'three', label: 'Derrière l’arc', x: 1.4, z: -71.5, points: 3 },
]

/** Gauge value (0..1) after holding for `held` seconds: fills, then comes back down. */
export function gaugeAt(held: number): number {
  const u = (Math.max(0, held) / SHOT.chargeTime) % 2
  return u <= 1 ? u : 2 - u
}

export const inPerfectZone = (g: number) => g >= SHOT.perfect.from && g <= SHOT.perfect.to

/** Launch speed as a fraction of the exact speed for a gauge value. */
export function speedFactor(g: number): number {
  if (inPerfectZone(g)) return 1
  const raw = 1 + (g - SHOT.perfect.center) * SHOT.spread
  return 1 + (raw - 1) * (1 - SHOT.assist)
}

/** Aim error (rad, + = to the shooter's left) after the light assist. */
export function aimAssist(err: number): number {
  if (Math.abs(err) < SHOT.aimSnap) return 0
  return err * (1 - SHOT.assist)
}

/** Yaw that turns the avatar (+z forward) from a spot towards the hoop. */
export const spotYaw = (s: { x: number; z: number }) => Math.atan2(HOOP.x - s.x, HOOP.z - s.z)

/** World position of the ball at the release (the Shoot clip's documented release point). */
export function releasePoint(s: Spot): Vec3 {
  const [lx, ly, lz] = AVATAR_CLIPS.releaseBall as [number, number, number]
  const yaw = spotYaw(s)
  const c = Math.cos(yaw)
  const sn = Math.sin(yaw)
  return [s.x + lx * c + lz * sn, FLOOR_TOP + ly, s.z - lx * sn + lz * c]
}

/** Horizontal distance from the release to the rim centre, and height to climb. */
function geometry(s: Spot) {
  const p = releasePoint(s)
  return { p, d: Math.hypot(HOOP.x - p[0], HOOP.z - p[2]), h: HOOP.rimY - p[1] }
}

/** Launch angle of the parabola through the rim centre that drops in at SHOT.entryAngle. */
export function launchAngle(s: Spot): number {
  const { d, h } = geometry(s)
  return Math.atan((2 * h) / d + Math.tan(SHOT.entryAngle))
}

/** Horizontal distance travelled (same integrator, no collisions) when the ball comes down to height `h`. */
function rangeAt(speed: number, angle: number, h: number): number {
  let vx = speed * Math.cos(angle)
  let vy = speed * Math.sin(angle)
  let x = 0
  let y = 0
  const air = 1 - 0.02 * DT
  for (let i = 0; i < 2400; i++) {
    vy += GRAVITY * DT
    vx *= air
    vy *= air
    const px = x
    const py = y
    x += vx * DT
    y += vy * DT
    if (vy < 0 && y <= h) return px + ((x - px) * (py - h)) / (py - y)
  }
  return x
}

const exactSpeed = new Map<string, number>()

/** Speed that drops the ball centre through the centre of the rim from this spot (bisection). */
function perfectSpeed(s: Spot): number {
  const hit = exactSpeed.get(s.id)
  if (hit !== undefined) return hit
  const { d, h } = geometry(s)
  const angle = launchAngle(s)
  let lo = 3
  let hi = 16
  for (let i = 0; i < 50; i++) {
    const mid = (lo + hi) / 2
    if (rangeAt(mid, angle, h) < d) lo = mid
    else hi = mid
  }
  const v = (lo + hi) / 2
  exactSpeed.set(s.id, v)
  return v
}

/** Launch velocity for a speed factor and an (already assisted) aim offset in radians. */
export function launchVelocity(s: Spot, factor: number, aim: number): Vec3 {
  const p = releasePoint(s)
  const yaw = Math.atan2(HOOP.x - p[0], HOOP.z - p[2]) + aim
  const v = perfectSpeed(s) * factor
  const a = launchAngle(s)
  const h = v * Math.cos(a)
  return [Math.sin(yaw) * h, v * Math.sin(a), Math.cos(yaw) * h]
}

export interface ShotResult {
  made: boolean
  /** Made without touching the rim or the board. */
  swish: boolean
  /** The ball touched the rim before going in (or at all, for a miss). */
  rim: boolean
  sim: SimResult
  release: Vec3
  velocity: Vec3
}

/** Plays a whole shot with the deterministic physics: gauge value + raw aim error (rad). */
export function shootFrom(s: Spot, gauge: number, aim: number, seconds = 6): ShotResult {
  const release = releasePoint(s)
  const clamped = Math.max(-SHOT.maxAim, Math.min(SHOT.maxAim, aim))
  const velocity = launchVelocity(s, speedFactor(gauge), aimAssist(clamped))
  const sim = simulate(createBall(release, velocity), seconds)
  const until = sim.made ? sim.madeAt : Infinity
  const touched = sim.contacts.filter((c) => c.t <= until)
  const rim = touched.some((c) => c.kind === 'rim')
  return { made: sim.made, swish: sim.made && touched.every((c) => c.kind !== 'rim' && c.kind !== 'board'), rim, sim, release, velocity }
}

/**
 * The shooting camera: behind the shooter and over the right shoulder, far enough back and aimed low
 * enough to frame the whole body, feet to the raised ball, with the hoop in the upper part of the view
 * (checked on every spot by shotCamera.test.ts).
 */
export const SHOT_CAMERA = {
  /** behind the shooter, to their right, above the floor (m) */
  back: 3.9,
  side: 1,
  height: 2.2,
  /** aimed at a point this far in front of the shooter, towards the hoop, at this height (m) */
  lookAhead: 3,
  lookHeight: 1.6,
} as const

/** Where the shooting camera sits for a spot, and the point it looks at. */
export function shotCameraFor(s: Spot, pos: Vector3Like, look: Vector3Like) {
  const dx = HOOP.x - s.x
  const dz = HOOP.z - s.z
  const d = Math.hypot(dx, dz)
  const fx = dx / d
  const fz = dz / d
  // right of a viewer looking along (fx, fz)
  const rx = -fz
  const rz = fx
  const c = SHOT_CAMERA
  setV(pos, s.x - fx * c.back + rx * c.side, FLOOR_TOP + c.height, s.z - fz * c.back + rz * c.side)
  setV(look, s.x + fx * c.lookAhead, FLOOR_TOP + c.lookHeight, s.z + fz * c.lookAhead)
}
