import { useFrame } from '@react-three/fiber'
import { CapsuleCollider, RigidBody, useBeforePhysicsStep, useRapier, type RapierCollider, type RapierRigidBody } from '@react-three/rapier'
import { useEffect, useRef } from 'react'
import type { Group } from 'three'
import { useGameStore } from '../../store/useGameStore'
import { AvatarBoundary } from '../avatar/AvatarBoundary'
import { AvatarSlot } from '../avatar/AvatarSlot'
import { GltfAvatar, loadAvatar } from '../avatar/GltfAvatar'
import { ProceduralAvatar } from '../avatar/ProceduralAvatar'
import { orbit } from '../camera/orbit'
import { intentFromCodes, pressedKeys, type MoveIntent } from '../input/keymap'
import { nearestZone, type Zone } from '../interaction/zones'
import { GRAVITY, TURN_RATE, approachVelocity, dampAngle, desiredVelocity, facingYaw } from './movement'
import { FRAME_ORDER } from '../frameOrder'
import { SPAWN, playerState } from './playerState'

const IDLE: MoveIntent = { forward: 0, right: 0, run: false }
const CAPSULE_HALF = 0.55
const CAPSULE_RADIUS = 0.3

const POI_RADIUS = 7 // m: the head turns toward a section door or the ball within this distance

function pointOfInterest(px: number, pz: number, zones: readonly Zone[]) {
  let best: Zone | null = null
  let bestD = POI_RADIUS
  for (const z of zones) {
    const d = Math.hypot(z.x - px, z.z - pz)
    if (d <= bestD) {
      bestD = d
      best = z
    }
  }
  return best ? { x: best.x, y: best.id === 'ball' ? 0.3 : 1.7, z: best.z } : null
}

/** Gap the character controller keeps between the capsule and the ground (m); the avatar's feet
 * are lowered by it so that they touch the floor. */
export const CONTROLLER_OFFSET = 0.02

export function Player({ zones }: { zones: readonly Zone[] }) {
  const body = useRef<RapierRigidBody>(null)
  const collider = useRef<RapierCollider>(null)
  const visual = useRef<Group>(null)
  const facing = useRef(Math.PI)
  const { world } = useRapier()

  // Created in the effect (not useMemo): StrictMode's mount → cleanup → mount in development would
  // otherwise keep using a controller that the first cleanup already freed.
  const controllerRef = useRef<ReturnType<typeof world.createCharacterController> | null>(null)
  useEffect(() => {
    const c = world.createCharacterController(CONTROLLER_OFFSET)
    c.enableAutostep(0.3, 0.2, true)
    c.enableSnapToGround(0.3)
    c.setMaxSlopeClimbAngle((50 * Math.PI) / 180)
    controllerRef.current = c
    return () => {
      controllerRef.current = null
      world.removeCharacterController(c)
    }
  }, [world])

  // Simulation runs in the fixed physics step (frame-rate independent).
  useBeforePhysicsStep((w) => {
    const b = body.current
    const col = collider.current
    const controller = controllerRef.current
    if (!b || !col || !controller) return
    playerState.body = b
    const dt = w.timestep
    const playing = useGameStore.getState().phase === 'explore'
    const intent = playing ? intentFromCodes(pressedKeys) : IDLE
    playerState.velocity = approachVelocity(playerState.velocity, desiredVelocity(intent, orbit.yaw), dt)
    playerState.verticalSpeed = playerState.grounded ? -1 : playerState.verticalSpeed - GRAVITY * dt

    controller.computeColliderMovement(col, {
      x: playerState.velocity.x * dt,
      y: playerState.verticalSpeed * dt,
      z: playerState.velocity.z * dt,
    })
    const m = controller.computedMovement()
    playerState.grounded = controller.computedGrounded()
    const p = b.translation()
    if (p.y < -20) {
      b.setTranslation({ x: SPAWN[0], y: SPAWN[1], z: SPAWN[2] }, true)
      playerState.verticalSpeed = 0
      return
    }
    b.setNextKinematicTranslation({ x: p.x + m.x, y: p.y + m.y, z: p.z + m.z })
    playerState.speed = Math.hypot(m.x, m.z) / dt
  })

  // Render rate: read the interpolated transform, face the motion, detect nearby zones (before the avatar
  // poses, which holds planted feet against this heading).
  useFrame((_, dt) => {
    const v = visual.current
    if (!v) return
    v.getWorldPosition(playerState.position)
    const vel = playerState.velocity
    if (playerState.lockYaw !== null) facing.current = playerState.lockYaw
    else if (Math.hypot(vel.x, vel.z) > 0.3) facing.current = dampAngle(facing.current, facingYaw(vel), TURN_RATE, dt)
    v.rotation.y = facing.current
    useGameStore.getState().setNearby(nearestZone(playerState.position.x, playerState.position.z, zones))
    playerState.poi = pointOfInterest(playerState.position.x, playerState.position.z, zones)
  }, FRAME_ORDER.player)

  return (
    <RigidBody ref={body} type="kinematicPosition" colliders={false} position={SPAWN} enabledRotations={[false, false, false]}>
      <CapsuleCollider ref={collider} args={[CAPSULE_HALF, CAPSULE_RADIUS]} position={[0, CAPSULE_HALF + CAPSULE_RADIUS, 0]} />
      <group ref={visual}>
        {/* The placeholder shows while the GLB streams in, and stays if it fails to load or set up. */}
        <group position-y={-CONTROLLER_OFFSET}>
          <AvatarSlot load={loadAvatar} fallback={<ProceduralAvatar />}>
            {(gltf) => (
              <AvatarBoundary fallback={<ProceduralAvatar />}>
                <GltfAvatar gltf={gltf} />
              </AvatarBoundary>
            )}
          </AvatarSlot>
        </group>
      </group>
    </RigidBody>
  )
}
