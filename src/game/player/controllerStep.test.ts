import RAPIER from '@dimforge/rapier3d-compat'
import { beforeAll, describe, expect, it } from 'vitest'
import type { MoveIntent } from '../input/keymap'
import { stepPlayer, type StepState } from './controllerStep'

const DT = 1 / 60
const IDLE: MoveIntent = { forward: 0, right: 0, run: false }
const WALK: MoveIntent = { forward: 1, right: 0, run: false }
const RUN: MoveIntent = { forward: 1, right: 0, run: true }

beforeAll(async () => {
  await RAPIER.init()
})

/** The game's physics setup: the ground slab, the player's capsule and character controller (Player.tsx). */
function scene(x: number, z: number) {
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 })
  world.timestep = DT
  world.createCollider(RAPIER.ColliderDesc.cuboid(120, 0.5, 120).setTranslation(0, -0.5, -30))
  // a 12 cm sidewalk slab, as in the district
  world.createCollider(RAPIER.ColliderDesc.cuboid(1.5, 0.06, 20).setTranslation(-4.6, 0.06, -40))
  const body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(x, 0.4, z))
  const collider = world.createCollider(RAPIER.ColliderDesc.capsule(0.55, 0.3).setTranslation(0, 0.85, 0), body)
  const controller = world.createCharacterController(0.02)
  controller.enableAutostep(0.3, 0.2, true)
  controller.enableSnapToGround(0.3)
  controller.setMaxSlopeClimbAngle((50 * Math.PI) / 180)
  const state: StepState = { velocity: { x: 0, z: 0 }, verticalSpeed: 0, grounded: false, speed: 0 }
  const step = (intent: MoveIntent, yaw: number, seconds: number, each?: () => void) => {
    for (let i = 0; i < Math.round(seconds / DT); i++) {
      stepPlayer(controller, collider, body, state, intent, yaw, DT)
      world.step()
      each?.()
    }
  }
  return { body, state, step }
}

describe('player at rest', () => {
  // the three places of the idle recording (tools/record-idle.mjs), each reached by walking or running
  const cases = [
    { id: 'plaza after a walk', x: 6, z: 6, intent: WALK, yaw: 0.9 },
    { id: 'emblem after a diagonal walk', x: 0, z: -2, intent: WALK, yaw: 2.5 },
    { id: 'court after a run', x: 4, z: -72, intent: RUN, yaw: -1.2 },
  ]
  for (const c of cases) {
    it(`does not move for 20 s without input: ${c.id}`, () => {
      const { body, state, step } = scene(c.x, c.z)
      step(IDLE, c.yaw, 1) // land
      step(c.intent, c.yaw, 1.5)
      step(IDLE, c.yaw, 1.5) // the stop eases out
      const start = { ...body.translation() }
      let maxDrift = 0, maxDy = 0, maxSpeed = 0
      step(IDLE, c.yaw, 20, () => {
        const p = body.translation()
        maxDrift = Math.max(maxDrift, Math.hypot(p.x - start.x, p.z - start.z))
        maxDy = Math.max(maxDy, Math.abs(p.y - start.y))
        maxSpeed = Math.max(maxSpeed, state.speed)
      })
      expect(maxDrift, 'horizontal drift (m)').toBeLessThan(0.001)
      expect(maxDy, 'vertical drift (m)').toBeLessThan(0.001)
      expect(maxSpeed, 'reported speed (m/s)').toBeLessThan(0.01)
      expect(state.grounded).toBe(true)
    })
  }

  it('falls onto the ground when moved from outside while at rest (a teleport)', () => {
    const { body, state, step } = scene(6, 6)
    step(IDLE, 0, 1)
    step(WALK, 0, 1)
    step(IDLE, 0, 3)
    body.setTranslation({ x: 0, y: 0.6, z: -2 }, true)
    step(IDLE, 0, 1)
    expect(body.translation().y).toBeLessThan(0.05)
    expect(state.grounded).toBe(true)
  })

  it('lands fully on a raised slab after a teleport onto it, before it rests', () => {
    const { body, step } = scene(6, 6)
    step(IDLE, 0, 1)
    body.setTranslation({ x: -4.6, y: 0.6, z: -40 }, true)
    step(IDLE, 0, 2)
    // the controller keeps the capsule 2 cm (its offset) over what it stands on: 0.12 + 0.02
    expect(body.translation().y).toBeCloseTo(0.14, 2)
  })

  it('still walks off again from rest, and stays on the ground', () => {
    const { body, state, step } = scene(6, 6)
    step(IDLE, 0, 1)
    step(WALK, 0, 1.5)
    step(IDLE, 0, 3)
    const p0 = { ...body.translation() }
    step(WALK, 0, 1)
    const p1 = body.translation()
    expect(Math.hypot(p1.x - p0.x, p1.z - p0.z)).toBeGreaterThan(1)
    expect(state.grounded).toBe(true)
  })
})
