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
  /** a planted foot that the body has dragged this far lets go and steps (m) */
  maxSlip: 0.25,
  /** ...unless the other foot is in the air: it then holds on up to this far before stepping anyway */
  hardSlip: 0.45,
  /** standing still, a foot this far from its idle place steps there after `settleDelay` s */
  settle: 0.06,
  settleDelay: 0.3,
  /** blend times (s): into the lock, out of it when the animation lifts the foot, a settle step */
  lockIn: 0.05,
  release: 0.1,
  step: 0.3,
  /** height of a settle step (m) */
  stepLift: 0.05,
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
}

export interface FootLockState {
  locked: boolean
  weight: number
  stepping: boolean
  cool: number
  settleTime: number
  probe: 0 | 1
  anchor: { x: number; z: number }
  slip: { x: number; z: number }
  prev: [{ x: number; z: number }, { x: number; z: number }] | null
}

export const createFootLock = (): FootLockState => ({
  locked: false, weight: 0, stepping: false, cool: 0, settleTime: 0, probe: 0,
  anchor: { x: 0, z: 0 }, slip: { x: 0, z: 0 }, prev: null,
})

export interface FootTarget { x: number; y: number; z: number; weight: number; stepping: boolean }

function letGo(s: FootLockState, step: boolean) {
  s.locked = false
  s.stepping = step
  s.cool = step ? FOOT_LOCK.step : 0
  s.settleTime = 0
}

export function updateFootLock(s: FootLockState, f: FootFrame): FootTarget {
  const { ankle, heel, ball, dt } = f
  if (f.teleported) {
    Object.assign(s, createFootLock())
    return { x: ankle.x, y: ankle.y, z: ankle.z, weight: 0, stepping: false }
  }
  const probes = [heel, ball] as const
  const sole = Math.min(heel.y, ball.y) - f.ground
  const lowest: 0 | 1 = heel.y <= ball.y ? 0 : 1
  s.cool = Math.max(0, s.cool - dt)

  if (s.locked) {
    if (sole > FOOT_LOCK.releaseHeight) letGo(s, false) // the animation lifts the foot
    else if (lowest !== s.probe && s.prev) {
      // heel → ball (or back): the new contact point keeps the correction the old one had
      const p = s.prev[lowest]
      s.anchor = { x: p.x - s.slip.x, z: p.z - s.slip.z }
      s.probe = lowest
    }
  } else if (sole < FOOT_LOCK.contactHeight && s.cool <= 0) {
    s.locked = true
    s.stepping = false
    s.probe = lowest
    s.anchor = { x: probes[lowest].x, z: probes[lowest].z }
    s.slip = { x: 0, z: 0 }
  }

  if (s.locked) {
    const p = probes[s.probe]
    s.slip = { x: p.x - s.anchor.x, z: p.z - s.anchor.z }
    const len = Math.hypot(s.slip.x, s.slip.z)
    // dragged too far: step (a lifted step, never a slide back on the ground). While the other foot
    // is in the air this one keeps the body up and holds on, up to the hard limit.
    const limit = f.otherStepping ? FOOT_LOCK.hardSlip : FOOT_LOCK.maxSlip
    if (len > limit) {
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

  // a settle step lifts first and travels in the middle of its arc (eased), a lock blends linearly
  const u = 1 - s.weight
  const w = s.stepping ? 1 - u * u * (3 - 2 * u) : s.weight
  const lift = s.stepping ? FOOT_LOCK.stepLift * Math.sin(Math.PI * u) : 0
  return { x: ankle.x - w * s.slip.x, y: ankle.y + lift, z: ankle.z - w * s.slip.z, weight: w, stepping: s.stepping }
}
