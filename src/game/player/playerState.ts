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
  /** When set (mini-game), the avatar faces this yaw instead of its motion. */
  lockYaw: null as number | null,
  /** Nearest point of interest (section door, ball) within a few metres: the avatar's head turns to it. */
  poi: null as { x: number; y: number; z: number } | null,
}

export const SPAWN: [number, number, number] = [0, 0.2, 4]
