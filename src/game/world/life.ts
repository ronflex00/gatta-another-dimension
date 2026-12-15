import { walkables } from './district'
import { sidewalkSteps } from './ground'
import { createRng } from './rng'
import { contains, rect, type Rect } from './rect'

/**
 * Ambient life, as pure functions of time and state (Life.tsx only draws them):
 * pigeons that scatter when the player walks into them, drifting clouds, chimney smoke,
 * falling leaves and idle passers-by.
 */

// ——— pigeons ———

export const SCARE_RADIUS = 2.8
/** The flock comes back once the player has been this far from its home for RETURN_DELAY s. */
const RETURN_RADIUS = 7
const RETURN_DELAY = 3
const FLEE_TIME = 1.6
const RETURN_TIME = 2.5
const CIRCLE_RADIUS = 6
const CIRCLE_HEIGHT = 9

export type BirdState = 'ground' | 'flee' | 'circling' | 'return'

export interface Bird {
  state: BirdState
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  yaw: number
  /** Time in the current state; drives pecking and wing beats in the renderer. */
  t: number
  /** Own spot on the ground. */
  sx: number
  sz: number
  /** Angle on the circle while circling, and the start of the way back. */
  angle: number
  from: [number, number, number]
  speed: number
}

export interface Flock {
  home: { x: number; z: number }
  birds: Bird[]
  calm: number
}

export function createFlock(home: { x: number; z: number }, count: number, seed: number): Flock {
  const rng = createRng(seed)
  const birds: Bird[] = []
  for (let i = 0; i < count; i++) {
    const a = rng.range(0, Math.PI * 2)
    const r = rng.range(0.2, 1.2)
    const sx = home.x + Math.cos(a) * r
    const sz = home.z + Math.sin(a) * r
    birds.push({
      state: 'ground', x: sx, y: 0, z: sz, vx: 0, vy: 0, vz: 0, yaw: rng.range(0, Math.PI * 2),
      t: rng.range(0, 3), sx, sz, angle: 0, from: [sx, 0, sz], speed: rng.range(0.7, 1.1),
    })
  }
  return { home, birds, calm: 0 }
}

export function stepFlock(f: Flock, player: { x: number; z: number }, dt: number): void {
  const away = Math.hypot(player.x - f.home.x, player.z - f.home.z) > RETURN_RADIUS
  f.calm = away ? f.calm + dt : 0
  for (const b of f.birds) {
    b.t += dt
    if (b.state === 'ground') {
      const dx = b.x - player.x
      const dz = b.z - player.z
      const d = Math.hypot(dx, dz)
      if (d < SCARE_RADIUS) {
        const nx = d > 1e-3 ? dx / d : Math.cos(b.yaw)
        const nz = d > 1e-3 ? dz / d : Math.sin(b.yaw)
        const s = 3.5 + b.speed * 1.5
        b.state = 'flee'
        b.t = 0
        b.vx = nx * s
        b.vz = nz * s
        b.vy = 3.4 + b.speed
        b.yaw = Math.atan2(b.vx, b.vz)
      }
    } else if (b.state === 'flee') {
      b.x += b.vx * dt
      b.y += b.vy * dt
      b.z += b.vz * dt
      if (b.t > FLEE_TIME) {
        b.state = 'circling'
        b.t = 0
        b.angle = Math.atan2(b.z - f.home.z, b.x - f.home.x)
      }
    } else if (b.state === 'circling') {
      b.angle += (0.55 * b.speed) * dt
      const tx = f.home.x + Math.cos(b.angle) * CIRCLE_RADIUS * b.speed
      const tz = f.home.z + Math.sin(b.angle) * CIRCLE_RADIUS * b.speed
      const ty = CIRCLE_HEIGHT + b.speed * 2
      const k = 1 - Math.exp(-1.5 * dt)
      const nx = b.x + (tx - b.x) * k
      const nz = b.z + (tz - b.z) * k
      if (Math.hypot(nx - b.x, nz - b.z) > 1e-4) b.yaw = Math.atan2(nx - b.x, nz - b.z)
      b.x = nx
      b.z = nz
      b.y += (ty - b.y) * k
      if (f.calm > RETURN_DELAY) {
        b.state = 'return'
        b.t = 0
        b.from = [b.x, b.y, b.z]
      }
    } else {
      const u = Math.min(b.t / RETURN_TIME, 1)
      const e = u * u * (3 - 2 * u)
      b.x = b.from[0] + (b.sx - b.from[0]) * e
      b.z = b.from[2] + (b.sz - b.from[2]) * e
      b.y = Math.max(0, b.from[1] * (1 - e) + Math.sin(Math.PI * u) * 1.2)
      if (Math.hypot(b.sx - b.from[0], b.sz - b.from[2]) > 1e-3) b.yaw = Math.atan2(b.sx - b.from[0], b.sz - b.from[2])
      if (u >= 1) {
        b.state = 'ground'
        b.t = 0
        b.x = b.sx
        b.z = b.sz
        b.y = 0
      }
    }
    if (b.y < 0) b.y = 0
  }
}

/** Where the flocks peck: open ground on the plaza, the streets, the alley and the lot. */
export const FLOCK_HOMES: readonly { x: number; z: number }[] = [
  { x: -6, z: 6 }, { x: 2.5, z: -28 }, { x: -32, z: 0 }, { x: 32, z: 0 }, { x: 5, z: -62.5 },
]

// ——— clouds, smoke, leaves ———

const CLOUD_SPAN = 260
const CLOUD_SPEED = 1.6

/** x of a cloud that started at x0, drifting east and wrapping round the sky. */
export function cloudX(t: number, x0: number): number {
  const v = x0 + t * CLOUD_SPEED + CLOUD_SPAN
  const span = CLOUD_SPAN * 2
  return (((v % span) + span) % span) - CLOUD_SPAN
}

const PUFF_RATE = 0.25 // lives per second

/** Puff i of n from a chimney at time t: rise (m), sideways drift (m), scale (0…1). */
export function smokePuff(t: number, i: number, n: number) {
  const v = t * PUFF_RATE + i / n
  const age = v - Math.floor(v)
  return { rise: age * 5, drift: age * age * 1.8, scale: Math.sin(Math.PI * age) }
}

/** Leaves fall over this area of the plaza. */
export const PLAZA_LEAVES = rect(-13, -13, 13, 13)

export function leafPose(t: number, i: number) {
  const r = createRng(1000 + i * 17)
  const period = r.range(6, 11)
  const cx = r.range(-8, 8)
  const cz = r.range(-8, 8)
  const ph = r.range(0, Math.PI * 2)
  const v = t / period + r.next()
  const u = v - Math.floor(v)
  return {
    x: cx + Math.sin(t * 0.9 + ph) * 1.8 + u * 2,
    y: 4.5 * (1 - u) + 0.03,
    z: cz + Math.cos(t * 0.7 + ph) * 1.4,
    spin: t * r.range(1.5, 3) + ph,
    /** Shrinks to nothing as it lands, so the loop never pops. */
    scale: Math.min(1, (1 - u) * 8),
  }
}

// ——— passers-by ———

export const NPC_SIZE = 0.6

export interface Npc {
  x: number
  z: number
  rotY: number
  y: number
  palette: number
  /** Idle phase so they never breathe in sync. */
  phase: number
}

const steps = sidewalkSteps(walkables)
const npc = (x: number, z: number, rotY: number, palette: number, phase: number): Npc =>
  ({ x, z, rotY, palette, phase, y: steps.find((s) => contains(s.rect, x, z))?.height ?? 0 })

export const npcs: readonly Npc[] = [
  npc(11.5, 12.5, -2.4, 0, 0.1),
  npc(-12, 12.8, 2.5, 1, 1.7),
  npc(-5.2, -33, Math.PI / 2, 2, 0.9),
  npc(33, 2.3, Math.PI, 3, 2.6),
  npc(-20, -4.2, 0, 1, 3.3),
  npc(-11.5, -67, 1.2, 0, 4.1),
]

export function npcBlockers(): Rect[] {
  const h = NPC_SIZE / 2
  return npcs.map((n) => rect(n.x - h, n.z - h, n.x + h, n.z + h))
}
