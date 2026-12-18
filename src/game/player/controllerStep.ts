import type { MoveIntent } from '../input/keymap'
import { GRAVITY, approachVelocity, desiredVelocity, type Vec2 } from './movement'

type V3 = { x: number; y: number; z: number }

/** Below this speed (m/s) with no input, the eased stop has ended: the velocity is exactly zero. */
export const REST_SPEED = 0.02
/** The body rests only once the controller has stopped bringing it down onto the ground (m per step). */
export const REST_SETTLE = 0.0005

/** The parts of Rapier's character controller, collider and kinematic body that one physics step uses. */
export interface StepController<C> {
  computeColliderMovement(collider: C, desired: V3): void
  computedMovement(): V3
  computedGrounded(): boolean
}
export interface StepBody {
  translation(): V3
  setNextKinematicTranslation(p: V3): void
}
export interface StepState {
  velocity: Vec2
  verticalSpeed: number
  grounded: boolean
  /** horizontal speed achieved after collisions (m/s) */
  speed: number
  /** where the body came to rest on the ground; null while it moves */
  rest?: V3 | null
  /** controller steps still to run before the body may rest again (after it was moved from outside) */
  unsettled?: number
  /** vertical move of the last controller step (m) */
  lastDy?: number
}

/**
 * One fixed physics step of the player: velocity eased toward the input, gravity, and the character
 * controller's collision-corrected move applied to the kinematic body.
 */
export function stepPlayer<C>(controller: StepController<C>, collider: C, body: StepBody, s: StepState, intent: MoveIntent, cameraYaw: number, dt: number) {
  const desired = desiredVelocity(intent, cameraYaw)
  s.velocity = approachVelocity(s.velocity, desired, dt)
  // the exponential stop never reaches zero by itself: a body left with a residual micro-velocity keeps
  // asking the controller to move, and it creeps
  if (desired.x === 0 && desired.z === 0 && Math.hypot(s.velocity.x, s.velocity.z) < REST_SPEED) s.velocity = { x: 0, z: 0 }
  const p = body.translation()
  if (s.rest && (p.x !== s.rest.x || p.y !== s.rest.y || p.z !== s.rest.z)) {
    // moved from outside while at rest (a teleport): whatever ground it stood on is no longer under it.
    // Rapier still answers the next query from the collider's old place (it follows the body at the
    // world step), so the controller has to run twice before its "grounded" can be trusted again
    s.rest = null
    s.grounded = false
    s.unsettled = 2
  }
  const settled = !s.unsettled && Math.abs(s.lastDy ?? 0) < REST_SETTLE
  if (s.grounded && settled && s.velocity.x === 0 && s.velocity.z === 0) {
    // At rest on the ground there is nothing to move. The controller is not asked to: pressing the capsule
    // down each step (below) lets it settle into the floor while walking, and at rest Rapier pushes it back
    // out by a fraction of a millimetre per step, then resolves the contact with sideways jumps of several
    // millimetres, which the planted feet feel as a tremble and finally a step.
    s.rest ??= { x: p.x, y: p.y, z: p.z }
    s.speed = 0
    return
  }
  s.rest = null
  s.verticalSpeed = s.grounded ? -1 : s.verticalSpeed - GRAVITY * dt
  controller.computeColliderMovement(collider, { x: s.velocity.x * dt, y: s.verticalSpeed * dt, z: s.velocity.z * dt })
  const m = controller.computedMovement()
  s.grounded = controller.computedGrounded()
  if (s.unsettled) s.unsettled--
  s.lastDy = m.y
  body.setNextKinematicTranslation({ x: p.x + m.x, y: p.y + m.y, z: p.z + m.z })
  s.speed = Math.hypot(m.x, m.z) / dt
}
