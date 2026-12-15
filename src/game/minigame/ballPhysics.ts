import { BALL, FLOOR_TOP, HOOP } from '../world/court'

/**
 * Basketball physics for the 5 SHOTS mini-game: a small deterministic integrator (semi-implicit
 * Euler at a fixed 240 Hz step) against the few things a ball can hit on the court: the floor,
 * the backboard, the rim (a real torus, not a box), the arm and the pole.
 *
 * Why not Rapier for the ball: @react-three/rapier 2.2 works with this stack (it drives the
 * player), but it has no torus primitive (the rim would be a ring of spheres or a trimesh),
 * and its WASM world is awkward to step inside Vitest. A ~150-line integrator is exact for a
 * sphere, fully deterministic and testable in plain Node. See findings.md (Phase 5).
 */

export type Vec3 = [number, number, number]
export type ContactKind = 'floor' | 'rim' | 'board' | 'post'
export interface Contact {
  kind: ContactKind
  /** Normal speed at impact (m/s), for sounds and feedback. */
  speed: number
}

export interface BallState {
  pos: Vec3
  vel: Vec3
  asleep: boolean
  /** Time (s) spent slow on the floor, for sleeping. */
  still: number
}

export const DT = 1 / 240
export const GRAVITY = -9.81
/** Restitution per surface: a basketball keeps ~78 % of its speed on hard court, rims are deader. */
export const RESTITUTION: Record<ContactKind, number> = { floor: 0.78, rim: 0.55, board: 0.62, post: 0.4 }
/** Tangential speed lost per impact, as a fraction of the normal impulse (Coulomb-like). */
const FRICTION: Record<ContactKind, number> = { floor: 0.18, rim: 0.25, board: 0.2, post: 0.3 }
/** Under this normal speed (m/s) a contact does not bounce: kills micro-bounces. */
const REST_SPEED = 0.35
/** Rolling resistance on the floor (1/s) and air drag (1/s). */
const ROLL_DAMP = 0.9
const AIR_DAMP = 0.02
const SLEEP_SPEED = 0.06
const SLEEP_TIME = 0.35

const RIM_TUBE = 0.011
const BOARD = {
  c: [HOOP.x, HOOP.board.bottom + HOOP.board.h / 2, HOOP.board.z] as Vec3,
  h: [HOOP.board.w / 2, HOOP.board.h / 2, 0.025] as Vec3,
}
const ARM_Z0 = HOOP.pole.z
const ARM_Z1 = HOOP.board.z - 0.03
const POSTS: { c: Vec3; h: Vec3 }[] = [
  { c: [0, 1.95, HOOP.pole.z], h: [0.15, 1.95, 0.15] },
  { c: [0, 3.75, (ARM_Z0 + ARM_Z1) / 2], h: [0.06, 0.06, (ARM_Z1 - ARM_Z0) / 2] },
]

export function createBall(pos: Vec3, vel: Vec3 = [0, 0, 0]): BallState {
  return { pos: [...pos], vel: [...vel], asleep: false, still: 0 }
}

/** Pushes the ball out along n (unit) by depth and bounces its velocity. */
function resolve(b: BallState, n: Vec3, depth: number, kind: ContactKind, onContact?: (c: Contact) => void) {
  b.pos[0] += n[0] * depth
  b.pos[1] += n[1] * depth
  b.pos[2] += n[2] * depth
  const vn = b.vel[0] * n[0] + b.vel[1] * n[1] + b.vel[2] * n[2]
  if (vn >= 0) return
  const e = -vn < REST_SPEED ? 0 : RESTITUTION[kind]
  const t: Vec3 = [b.vel[0] - vn * n[0], b.vel[1] - vn * n[1], b.vel[2] - vn * n[2]]
  const tl = Math.hypot(t[0], t[1], t[2])
  const keep = tl > 1e-9 ? Math.max(0, 1 - (FRICTION[kind] * (1 + e) * -vn) / tl) : 0
  for (let i = 0; i < 3; i++) b.vel[i] = t[i]! * keep - e * vn * n[i]!
  if (-vn >= REST_SPEED) onContact?.({ kind, speed: -vn })
}

function boxContact(b: BallState, c: Vec3, h: Vec3, kind: ContactKind, onContact?: (c: Contact) => void) {
  const q: Vec3 = [0, 0, 0]
  let inside = true
  for (let i = 0; i < 3; i++) {
    const lo = c[i]! - h[i]!
    const hi = c[i]! + h[i]!
    const p = b.pos[i]!
    q[i] = p < lo ? lo : p > hi ? hi : p
    if (p < lo || p > hi) inside = false
  }
  if (inside) {
    // centre inside the box (only after a huge step): leave by the closest face
    let axis = 0
    let best = Infinity
    let sign = 1
    for (let i = 0; i < 3; i++) {
      const d = b.pos[i]! - c[i]!
      const pen = h[i]! - Math.abs(d)
      if (pen < best) { best = pen; axis = i; sign = d >= 0 ? 1 : -1 }
    }
    const n: Vec3 = [0, 0, 0]
    n[axis] = sign
    resolve(b, n, best + BALL.r, kind, onContact)
    return
  }
  const d: Vec3 = [b.pos[0] - q[0], b.pos[1] - q[1], b.pos[2] - q[2]]
  const dist = Math.hypot(d[0], d[1], d[2])
  if (dist >= BALL.r || dist < 1e-9) return
  resolve(b, [d[0] / dist, d[1] / dist, d[2] / dist], BALL.r - dist, kind, onContact)
}

function rimContact(b: BallState, onContact?: (c: Contact) => void) {
  // closest point on the rim's centre circle, then a sphere-vs-tube test
  const dx = b.pos[0] - HOOP.x
  const dz = b.pos[2] - HOOP.z
  const rh = Math.hypot(dx, dz)
  const ux = rh > 1e-9 ? dx / rh : 1
  const uz = rh > 1e-9 ? dz / rh : 0
  const c: Vec3 = [HOOP.x + ux * HOOP.rimR, HOOP.rimY, HOOP.z + uz * HOOP.rimR]
  const d: Vec3 = [b.pos[0] - c[0], b.pos[1] - c[1], b.pos[2] - c[2]]
  const dist = Math.hypot(d[0], d[1], d[2])
  const reach = BALL.r + RIM_TUBE
  if (dist >= reach || dist < 1e-9) return
  resolve(b, [d[0] / dist, d[1] / dist, d[2] / dist], reach - dist, 'rim', onContact)
}

/** Advances the ball by one fixed step. */
export function step(b: BallState, onContact?: (c: Contact) => void) {
  if (b.asleep) return
  b.vel[1] += GRAVITY * DT
  const air = 1 - AIR_DAMP * DT
  for (let i = 0; i < 3; i++) {
    b.vel[i] = b.vel[i]! * air
    b.pos[i] = b.pos[i]! + b.vel[i]! * DT
  }
  rimContact(b, onContact)
  boxContact(b, BOARD.c, BOARD.h, 'board', onContact)
  for (const p of POSTS) boxContact(b, p.c, p.h, 'post', onContact)

  const floor = FLOOR_TOP + BALL.r
  let grounded = false
  if (b.pos[1] <= floor) {
    resolve(b, [0, 1, 0], floor - b.pos[1], 'floor', onContact)
    grounded = b.vel[1] < REST_SPEED
  }
  if (grounded) {
    b.vel[1] = Math.max(0, b.vel[1])
    const roll = Math.exp(-ROLL_DAMP * DT)
    b.vel[0] *= roll
    b.vel[2] *= roll
    const speed = Math.hypot(b.vel[0], b.vel[1], b.vel[2])
    b.still = speed < SLEEP_SPEED ? b.still + DT : 0
    if (b.still >= SLEEP_TIME) {
      b.asleep = true
      b.vel = [0, 0, 0]
      b.pos[1] = floor
    }
  } else {
    b.still = 0
  }
}

/**
 * "Through the hoop" sensor. A basket is the ball centre crossing a disc under the rim going
 * down, after it entered the ring from above. Counted once (no double counting); a ball that came
 * up through the ring from below cannot score on the way back down.
 */
export class BasketDetector {
  made = false
  private armed = false
  private fromBelow = false
  static readonly SENSOR_Y = HOOP.rimY - BALL.r

  update(prev: Vec3, cur: Vec3): boolean {
    if (this.made) return false
    const inRing = (p: Vec3) => Math.hypot(p[0] - HOOP.x, p[2] - HOOP.z) < HOOP.rimR
    const rim = HOOP.rimY
    // upward through the rim plane, inside the ring: the ball came from below
    if (prev[1] < rim && cur[1] >= rim && inRing(cur)) this.fromBelow = true
    if (!inRing(cur) || cur[1] < BasketDetector.SENSOR_Y - 0.5) {
      this.fromBelow = false
      this.armed = false
    }
    if (prev[1] >= rim && cur[1] < rim && inRing(cur) && !this.fromBelow) this.armed = true
    if (cur[1] > rim + BALL.r) this.armed = false
    const s = BasketDetector.SENSOR_Y
    if (this.armed && prev[1] >= s && cur[1] < s && inRing(cur)) {
      this.made = true
      return true
    }
    return false
  }
}

export interface SimResult {
  ball: BallState
  path: Vec3[]
  contacts: (Contact & { t: number })[]
  made: boolean
  /** Time (s) the basket was scored, or -1. */
  madeAt: number
}

/** Runs a ball for up to `seconds` (stops early once asleep), recording every step. */
export function simulate(ball: BallState, seconds: number): SimResult {
  const det = new BasketDetector()
  const path: Vec3[] = [[...ball.pos]]
  const contacts: SimResult['contacts'] = []
  let madeAt = -1
  const n = Math.round(seconds / DT)
  for (let i = 0; i < n && !ball.asleep; i++) {
    const prev: Vec3 = [...ball.pos]
    step(ball, (c) => contacts.push({ ...c, t: (i + 1) * DT }))
    if (det.update(prev, ball.pos)) madeAt = (i + 1) * DT
    path.push([...ball.pos])
  }
  return { ball, path, contacts, made: det.made, madeAt }
}
