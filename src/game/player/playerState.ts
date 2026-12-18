import { Vector3 } from 'three'
import type { RapierRigidBody } from '@react-three/rapier'
import type { Vec2 } from './movement'

/** Mutable runtime state shared by the physics step, the avatar and the camera (no re-renders). */
export const playerState = {
  /** Interpolated world position of the feet (render rate). */
  position: new Vector3(),
  velocity: { x: 0, z: 0 } as Vec2,
  verticalSpeed: 0,
  grounded: false,
  /** Horizontal speed actually achieved after collisions, m/s. */
  speed: 0,
  body: null as RapierRigidBody | null,
  /** physics step bookkeeping (controllerStep.ts): where the body rests, steps before it may rest again,
   * vertical move of the last controller step */
  rest: null as { x: number; y: number; z: number } | null,
  unsettled: 0,
  lastDy: 0,
  /** When set (mini-game), the avatar faces this yaw instead of its motion. */
  lockYaw: null as number | null,
  /** Nearest point of interest (section door, ball) within a few metres: the avatar's head turns to it. */
  poi: null as { x: number; y: number; z: number } | null,
  /** Height of the visible ground at a point (the world plugs its own in): the floor is drawn 1 to 3.5 cm
   * above the physics floor, so the avatar's feet stand on this rather than on the collider. */
  surfaceAt: ((_x: number, _z: number) => -Infinity) as (x: number, z: number) => number,
}

export const SPAWN: [number, number, number] = [0, 0.2, 4]
