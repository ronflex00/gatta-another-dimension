import type { Collider, HalfSpace, World } from '@dimforge/rapier3d-compat'

/** Rapier's ShapeType values, without importing Rapier itself into this chunk (it is loaded with the 3D scene). */
export const SHAPE = { cuboid: 1, halfSpace: 17 } as const

/**
 * Height of the bottom of a sphere of `radius` centred over (x, z) when it rests on the static ground
 * there: the highest support whose rest height lies between `below` and `above`, or null when there is
 * none or one of the shapes there cannot be read exactly.
 *
 * Rapier's own shape casts answer within a tolerance that grows with the size of the boxes (0.3 mm for a
 * 2 m tile, several mm on some frames for the character controller). This reads the plane and the upright
 * boxes themselves, so the player can be set exactly on what it stands on.
 */
export function restHeight(world: World, x: number, z: number, below: number, above: number, radius: number, exclude?: Collider): number | null {
  let best: number | null = null
  let unreadable = false
  world.collidersWithAabbIntersectingAabb(
    { x, y: (below + above) / 2, z },
    { x: radius, y: (above - below) / 2 + radius, z: radius },
    (c) => {
      if (c === exclude || c.isSensor()) return true
      const h = supportOf(c, x, z, radius)
      if (h === undefined) {
        unreadable = true
        return false
      }
      if (h !== null && h >= below && h <= above && (best === null || h > best)) best = h
      return true
    },
  )
  return unreadable ? null : best
}

/** The rest height a collider gives the sphere; null when it does not carry it, undefined when unknown. */
function supportOf(c: Collider, x: number, z: number, radius: number): number | null | undefined {
  const t = c.translation()
  const q = c.rotation()
  // only upright shapes: turned about the vertical axis at most
  if (Math.abs(q.x) > 1e-6 || Math.abs(q.z) > 1e-6) return undefined
  const type: number = c.shapeType()
  if (type === SHAPE.halfSpace) {
    const n = (c.shape as HalfSpace).normal
    return Math.abs(n.x) < 1e-6 && Math.abs(n.z) < 1e-6 && n.y > 0 ? t.y : undefined
  }
  if (type !== SHAPE.cuboid) return undefined
  const he = c.halfExtents()
  const yaw = 2 * Math.atan2(q.y, q.w)
  const cos = Math.cos(yaw)
  const sin = Math.sin(yaw)
  const dx = x - t.x
  const dz = z - t.z
  const lx = dx * cos - dz * sin
  const lz = dx * sin + dz * cos
  const d = Math.hypot(lx - Math.max(-he.x, Math.min(he.x, lx)), lz - Math.max(-he.z, Math.min(he.z, lz)))
  if (d >= radius) return null
  return t.y + he.y - radius + Math.sqrt(radius * radius - d * d)
}
