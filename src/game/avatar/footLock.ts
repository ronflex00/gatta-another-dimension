/**
 * Foot locking: while the animated foot is on the ground, the lowest point of its sole (heel, then
 * ball of the foot) stays where it landed in the world. The clips are in place and their rate
 * matches the ground speed, so in a steady walk this changes nothing; it removes the slide of
 * blends (start, stop, walk/run), of turns and of the idle weight shift. Pure state machine: the
 * avatar component reads the animated pose, asks for the ankle target and solves the leg IK.
 */

export const FOOT_LOCK = {
  /** sole height above the ground that starts a contact / ends it (m) */
  contactHeight: 0.012,
  releaseHeight: 0.02,
  /** the held sole point hands over to the other one only when that one is this much lower (m): a flat
   * sneaker has its heel and pivot on the floor together, and must not swap between them every frame */
  switchMargin: 0.003,
  /** a planted foot keeps the heading it landed with; past this twist (rad) of the body over it, it steps */
  maxTwist: 0.6,
  /** a planted foot that the body has dragged this far lets go and steps (m) */
  maxSlip: 0.25,
  /** ...unless the other foot is in the air: it then holds on up to this far before stepping anyway */
  hardSlip: 0.45,
  /** standing still, a foot this far from its idle place steps there after `settleDelay` s */
  settle: 0.06,
  settleDelay: 0.3,
  /** blend times (s): into the lock, out of it when the animation lifts the foot, a settle step */
  lockIn: 0.001, // at once: a foot locks the frame it touches, when nothing is to correct yet
  release: 0.1,
  step: 0.3,
  /** a new lock holds the sole where it was drawn last frame when that is this close; a foot the
   * animation sweeps faster than this (a turnaround blend) is held where it touches (m) */
  catchUp: 0.03,
  /** height of a settle step (m) */
  stepLift: 0.05,
  /** fractions of a step: by `stepTravel` it has travelled and locks where it is (the animated foot it
   * chased may still slide: a run stopping), the rest of its lift then comes down on that spot by `stepDown` */
  stepTravel: 0.65,
  stepDown: 0.8,
} as const

type V3 = { x: number; y: number; z: number }

export interface FootFrame {
  /** animated (unlocked) positions in world space this frame */
  ankle: V3
  heel: V3
  ball: V3
  /** ground height under the avatar */
  ground: number
  bodySpeed: number
  otherStepping: boolean
  teleported: boolean
  dt: number
  /** heading of the animated foot (rad, about the vertical): held while the foot is planted */
  yaw?: number
}

export interface FootLockState {
  locked: boolean
  weight: number
  stepping: boolean
  settleTime: number
  probe: 0 | 1
  /** heading the foot landed with */
  yaw: number
  anchor: { x: number; z: number }
  slip: { x: number; z: number }
  prev: [{ x: number; z: number }, { x: number; z: number }] | null
  /** last output's rotation and pivot: where the sole points really were */
  lastTurn: number
  lastPivot: { x: number; z: number }
  /** where the heel and ball were drawn last frame: a new lock holds the sole there, not a frame on */
  drawn: [{ x: number; z: number }, { x: number; z: number }] | null
  /** lift left when a step locked in the air, and how fast it comes down (m, m/s) */
  land: number
  landRate: number
}

export const createFootLock = (): FootLockState => ({
  locked: false, weight: 0, stepping: false, settleTime: 0, probe: 0, yaw: 0,
  anchor: { x: 0, z: 0 }, slip: { x: 0, z: 0 }, prev: null, lastTurn: 0, lastPivot: { x: 0, z: 0 }, drawn: null, land: 0, landRate: 0,
})

export interface FootTarget {
  x: number; y: number; z: number; weight: number; stepping: boolean
  /** how far the ankle was raised so that no sole point is under the ground (m): a blend of poses can
   * push a heel into the floor; the leg IK must run whenever this is not 0 */
  floor: number
  /** rotation about the vertical (rad) that turns the animated foot back onto its held heading, about
   * `pivot` (the held sole point): the ankle target above already includes it */
  turn: number
  pivot: { x: number; z: number }
}

/** The leg cannot reach where this foot is held (the body turned or moved away): it steps out. */
export function stepOut(s: FootLockState) {
  if (s.locked) letGo(s, true)
}

function letGo(s: FootLockState, step: boolean) {
  s.locked = false
  s.stepping = step
  s.settleTime = 0
}

/** height of a step at fraction u of it: up, then down by `stepDown` */
const stepArc = (u: number) => FOOT_LOCK.stepLift * Math.sin(Math.PI * Math.min(1, u / FOOT_LOCK.stepDown))

const wrap = (a: number) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2))

export function updateFootLock(s: FootLockState, f: FootFrame): FootTarget {
  const { ankle, heel, ball, dt } = f
  if (f.teleported) {
    Object.assign(s, createFootLock())
    return { x: ankle.x, y: ankle.y, z: ankle.z, weight: 0, stepping: false, floor: 0, turn: 0, pivot: { x: ankle.x, z: ankle.z } }
  }
  const probes = [heel, ball] as const
  const sole = Math.min(heel.y, ball.y) - f.ground
  const lowest: 0 | 1 = heel.y <= ball.y ? 0 : 1

  if (s.locked) {
    if (sole > FOOT_LOCK.releaseHeight) letGo(s, false) // the animation lifts the foot
    else if (lowest !== s.probe && s.prev && probes[s.probe].y - probes[lowest].y > FOOT_LOCK.switchMargin) {
      // heel → ball (or back): the new contact point stays where the last corrected pose put it (held
      // point, plus the old-to-new offset turned back onto the held heading)
      const p = s.prev[lowest], o = s.prev[s.probe]
      const dx = p.x - o.x, dz = p.z - o.z, c = Math.cos(s.lastTurn), sn = Math.sin(s.lastTurn)
      s.anchor = { x: s.lastPivot.x + dx * c + dz * sn, z: s.lastPivot.z - dx * sn + dz * c }
      s.probe = lowest
    }
  } else if (sole < FOOT_LOCK.contactHeight && (!s.stepping || 1 - s.weight >= FOOT_LOCK.stepTravel - 1e-6)) {
    if (s.stepping) {
      const u0 = 1 - s.weight
      s.land = stepArc(u0)
      // never 0: a landing on a zero-length frame would make the rate infinite and the height NaN
      s.landRate = s.land / Math.max(dt, (FOOT_LOCK.stepDown - u0) * FOOT_LOCK.step, 1e-3)
    }
    s.locked = true
    s.stepping = false
    s.probe = lowest
    const d = s.drawn?.[lowest], p = probes[lowest]
    s.anchor = d && Math.hypot(d.x - p.x, d.z - p.z) < FOOT_LOCK.catchUp ? { ...d } : { x: p.x, z: p.z }
    s.slip = { x: 0, z: 0 }
    s.yaw = f.yaw ?? 0
  }
  const twist = f.yaw === undefined ? 0 : wrap(f.yaw - s.yaw)

  if (s.locked) {
    const p = probes[s.probe]
    s.slip = { x: p.x - s.anchor.x, z: p.z - s.anchor.z }
    const len = Math.hypot(s.slip.x, s.slip.z)
    // dragged too far: step (a lifted step, never a slide back on the ground). While the other foot
    // is in the air this one keeps the body up and holds on, up to the hard limit.
    const limit = f.otherStepping ? FOOT_LOCK.hardSlip : FOOT_LOCK.maxSlip
    if (Math.abs(twist) > FOOT_LOCK.maxTwist) {
      letGo(s, true) // the body turned too far over the foot: it steps round
    } else if (len > limit) {
      const k = limit / len
      s.slip = { x: s.slip.x * k, z: s.slip.z * k }
      letGo(s, true)
    } else if (f.bodySpeed < 0.05 && len > FOOT_LOCK.settle && !f.otherStepping) {
      s.settleTime += dt
      if (s.settleTime > FOOT_LOCK.settleDelay) letGo(s, true)
    } else {
      s.settleTime = 0
    }
  }

  const goal = s.locked ? 1 : 0
  const time = s.locked ? FOOT_LOCK.lockIn : s.stepping ? FOOT_LOCK.step : FOOT_LOCK.release
  s.weight += Math.sign(goal - s.weight) * Math.min(Math.abs(goal - s.weight), dt / time)
  if (!s.locked && s.weight <= 0) s.stepping = false
  s.prev = [{ x: heel.x, z: heel.z }, { x: ball.x, z: ball.z }]

  // a step lifts first, travels in the middle of its arc (eased) and comes straight down, so the sole
  // never moves near the ground; a release (the animation lifting the foot) blends linearly
  const u = 1 - s.weight
  const k = Math.min(1, Math.max(0, (u - 0.15) / (FOOT_LOCK.stepTravel - 0.15)))
  const w = s.stepping ? 1 - k * k * (3 - 2 * k) : s.weight
  const lift = (s.stepping ? stepArc(u) : 0) + s.land
  s.land = Math.max(0, s.land - s.landRate * dt)
  const floor = Math.max(0, -sole)
  // the held sole point, and the animated foot turned back about it onto the heading it landed with
  const held = probes[s.probe]
  const pivot = { x: held.x - w * s.slip.x, z: held.z - w * s.slip.z }
  const turn = -twist * w
  s.lastTurn = turn
  s.lastPivot = pivot
  const ax = ankle.x - w * s.slip.x - pivot.x, az = ankle.z - w * s.slip.z - pivot.z
  const c = Math.cos(turn), sn = Math.sin(turn) // rotation about +Y: (x, z) → (x c + z s, -x s + z c)
  const draw = (q: V3) => {
    const dx = q.x - w * s.slip.x - pivot.x, dz = q.z - w * s.slip.z - pivot.z
    return { x: pivot.x + dx * c + dz * sn, z: pivot.z - dx * sn + dz * c }
  }
  s.drawn = [draw(heel), draw(ball)]
  return {
    x: pivot.x + ax * c + az * sn, y: ankle.y + lift + floor, z: pivot.z - ax * sn + az * c,
    weight: w, stepping: s.stepping, floor, turn, pivot,
  }
}
