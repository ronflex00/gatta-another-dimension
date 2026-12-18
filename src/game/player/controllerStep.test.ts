import RAPIER from '@dimforge/rapier3d-compat'
import { beforeAll, describe, expect, it } from 'vitest'
import type { MoveIntent } from '../input/keymap'
import { walkables } from '../world/district'
import { physicsGround, sidewalkSteps } from '../world/ground'
import { contains, inflate } from '../world/rect'
import { stepPlayer, type StepState } from './controllerStep'
import { restHeight } from './groundSupport'

const DT = 1 / 60
const IDLE: MoveIntent = { forward: 0, right: 0, run: false }
const WALK: MoveIntent = { forward: 1, right: 0, run: false }
const RUN: MoveIntent = { forward: 1, right: 0, run: true }
/** The character controller's offset: the gap it keeps between the capsule and what it stands on (Player.tsx). */
const OFFSET = 0.02
const ground = physicsGround(walkables)
const steps = sidewalkSteps(walkables)
/** A sidewalk along z (2.5 m wide), crossed in x by the ground tests. */
const sidewalk = steps.find((st) => st.rect.x1 - st.rect.x0 < st.rect.z1 - st.rect.z0)!.rect
/** Top of the walking surface under a point: a sidewalk or the road. */
const topAt = (x: number, z: number) => (steps.some((st) => contains(st.rect, x, z)) ? 0.12 : 0)
/** Within a capsule radius (plus margin) of a curb, the capsule can lean on the curb's edge. */
const nearCurb = (x: number, z: number) => steps.some((st) => contains(inflate(st.rect, 0.35), x, z) && !contains(inflate(st.rect, -0.35), x, z))

beforeAll(async () => {
  await RAPIER.init()
})

/** The game's physics setup: its walking surfaces (City.tsx), the player's capsule and character controller (Player.tsx). */
function scene(x: number, z: number) {
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 })
  world.timestep = DT
  if (ground.plane) world.createCollider(new RAPIER.ColliderDesc(new RAPIER.HalfSpace({ x: 0, y: 1, z: 0 })))
  for (const b of ground.boxes) {
    const r = b.rect
    world.createCollider(RAPIER.ColliderDesc.cuboid((r.x1 - r.x0) / 2, (b.top - b.bottom) / 2, (r.z1 - r.z0) / 2)
      .setTranslation((r.x0 + r.x1) / 2, (b.top + b.bottom) / 2, (r.z0 + r.z1) / 2))
  }
  const body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(x, 0.4, z))
  const collider = world.createCollider(RAPIER.ColliderDesc.capsule(0.55, 0.3).setTranslation(0, 0.85, 0), body)
  const controller = world.createCharacterController(OFFSET)
  controller.enableAutostep(0.3, 0.2, true)
  controller.enableSnapToGround(0.3)
  controller.setMaxSlopeClimbAngle((50 * Math.PI) / 180)
  const state: StepState = { velocity: { x: 0, z: 0 }, verticalSpeed: 0, grounded: false, speed: 0 }
  const step = (intent: MoveIntent, yaw: number, seconds: number, each?: () => void) => {
    for (let i = 0; i < Math.round(seconds / DT); i++) {
      stepPlayer(controller, collider, body, state, intent, yaw, DT, (x, z, below, above) => restHeight(world, x, z, below, above, 0.3, collider))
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
    body.setTranslation({ x: (sidewalk.x0 + sidewalk.x1) / 2, y: 0.6, z: (sidewalk.z0 + sidewalk.z1) / 2 }, true)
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

describe('capsule on the ground', () => {
  // The capsule must stay on what it stands on, OFFSET above it, so that the avatar's feet only have the
  // visible floor's thickness to make up: walking, running, after a stop, on the road and on a sidewalk.
  for (const intent of [WALK, RUN]) {
    it(`keeps its gap within 2 mm while it ${intent.run ? 'runs' : 'walks'} on the road and a sidewalk, and after each stop`, () => {
      const zMid = (sidewalk.z0 + sidewalk.z1) / 2
      const xMid = (sidewalk.x0 + sidewalk.x1) / 2
      const { body, step } = scene(sidewalk.x0 - 4, zMid)
      const EAST = -Math.PI / 2 // forward is +x
      const NORTH = 0 // forward is -z
      const gaps = { road: [] as number[], sidewalk: [] as number[], rest: [] as number[] }
      const measure = (moving: boolean) => () => {
        const p = body.translation()
        if (nearCurb(p.x, p.z)) return
        const gap = p.y - topAt(p.x, p.z) - OFFSET
        if (!moving) gaps.rest.push(gap)
        else (topAt(p.x, p.z) > 0 ? gaps.sidewalk : gaps.road).push(gap)
      }
      /** Moves until the body passes `x`, then lets it stop for 2 s. */
      const moveEastTo = (x: number) => {
        for (let i = 0; i < 600 && body.translation().x < x; i++) step(intent, EAST, DT, measure(true))
        step(IDLE, EAST, 2, measure(false))
      }
      step(IDLE, EAST, 1) // land
      moveEastTo(sidewalk.x0 - 2) // on the road
      moveEastTo(xMid) // up onto the sidewalk
      step(intent, NORTH, 1.5, measure(true)) // along it
      step(IDLE, NORTH, 2, measure(false))
      moveEastTo(sidewalk.x1 + 2) // down onto the road on the other side
      for (const [where, list] of Object.entries(gaps)) {
        expect(list.length, `${where} frames`).toBeGreaterThan(20)
        const worst = Math.max(...list.map(Math.abs))
        expect(worst * 1000, `${where}: worst gap error (mm)`).toBeLessThan(2)
      }
    })
  }
})
