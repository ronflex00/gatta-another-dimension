import RAPIER from '@dimforge/rapier3d-compat'
import { beforeAll, describe, expect, it } from 'vitest'
import { restHeight, SHAPE } from './groundSupport'

beforeAll(async () => {
  await RAPIER.init()
})

const R = 0.3

function world(withPlane = true) {
  const w = new RAPIER.World({ x: 0, y: -9.81, z: 0 })
  if (withPlane) w.createCollider(new RAPIER.ColliderDesc(new RAPIER.HalfSpace({ x: 0, y: 1, z: 0 })))
  return w
}
/** A 12 cm slab over x 2..4, z -1..1. */
const slab = (w: RAPIER.World, yaw = 0) =>
  w.createCollider(RAPIER.ColliderDesc.cuboid(1, 0.06, 1).setTranslation(3, 0.06, 0)
    .setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }))
const ready = (w: RAPIER.World) => {
  w.step() // fills the broad phase the queries read
  return w
}

describe('restHeight', () => {
  it("uses Rapier's own shape type values", () => {
    expect(SHAPE.cuboid).toBe(RAPIER.ShapeType.Cuboid)
    expect(SHAPE.halfSpace).toBe(RAPIER.ShapeType.HalfSpace)
  })

  it('is the plane height on open ground', () => {
    const w = ready(world())
    expect(restHeight(w, 0, 0, -0.3, 0.3, R)).toBeCloseTo(0, 6)
  })

  it('is the top of a box under the whole sphere', () => {
    const w = world()
    slab(w)
    ready(w)
    expect(restHeight(w, 3, 0, -0.3, 0.3, R)).toBeCloseTo(0.12, 6)
  })

  it('follows the sphere rolling over the edge of a box', () => {
    const w = world()
    slab(w)
    ready(w)
    // 15 cm past the edge, the sphere rests on the edge: its centre is √(r² − d²) above it
    expect(restHeight(w, 1.85, 0, -0.3, 0.3, R)).toBeCloseTo(0.12 - R + Math.sqrt(R * R - 0.15 * 0.15), 6)
    // past a radius from the edge, only the plane carries it
    expect(restHeight(w, 1.65, 0, -0.3, 0.3, R)).toBeCloseTo(0, 6)
  })

  it('reads a box turned about the vertical axis in its own frame', () => {
    const w = world()
    slab(w, Math.PI / 4)
    ready(w)
    // the slab's corner at 45° reaches √2 m from its centre along x
    expect(restHeight(w, 3 + 1.3, 0, -0.3, 0.3, R)).toBeCloseTo(0.12, 6)
    expect(restHeight(w, 3 + Math.SQRT2 + 0.31, 0, -0.3, 0.3, R)).toBeCloseTo(0, 6)
  })

  it('turns a long box the way Rapier does', () => {
    const w = world()
    const yaw = Math.PI / 6
    // a 2 m × 0.4 m plank; turning by +yaw about y takes its long axis (local x) to (cos, 0, −sin)
    w.createCollider(RAPIER.ColliderDesc.cuboid(1, 0.06, 0.2).setTranslation(0, 0.06, 0)
      .setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }))
    ready(w)
    const along = (k: number, side: number) => restHeight(w, k * Math.cos(yaw), -side * k * Math.sin(yaw), -0.3, 0.3, R)
    expect(along(0.9, 1)).toBeCloseTo(0.12, 6)
    // the mirrored direction is 0.9·sin(2·30°) ≈ 0.78 m off the plank's axis
    expect(along(0.9, -1)).toBeCloseTo(0, 6)
    // Rapier agrees: a ray straight down hits the plank's top there
    const hit = w.castRay(new RAPIER.Ray({ x: 0.9 * Math.cos(yaw), y: 1, z: -0.9 * Math.sin(yaw) }, { x: 0, y: -1, z: 0 }), 2, true)
    expect(hit?.timeOfImpact).toBeCloseTo(1 - 0.12, 4)
  })

  it('ignores what is above the searched band (a wall beside the feet) and the excluded collider', () => {
    const w = world()
    w.createCollider(RAPIER.ColliderDesc.cuboid(0.5, 2, 0.5).setTranslation(0.7, 2, 0))
    const own = w.createCollider(RAPIER.ColliderDesc.cuboid(0.3, 0.05, 0.3).setTranslation(0, 0.05, 0))
    ready(w)
    expect(restHeight(w, 0, 0, -0.3, 0.3, R, own)).toBeCloseTo(0, 6)
  })

  it('is null over nothing, and over a shape it cannot read exactly', () => {
    const empty = ready(world(false))
    expect(restHeight(empty, 0, 0, -0.3, 0.3, R)).toBeNull()
    const w = world()
    w.createCollider(RAPIER.ColliderDesc.ball(0.5).setTranslation(0, -0.3, 0))
    ready(w)
    expect(restHeight(w, 0, 0, -0.3, 0.3, R)).toBeNull()
  })
})
