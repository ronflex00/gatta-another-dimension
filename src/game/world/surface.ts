import type { Part } from './buildingKit'
import { courtSurfaceParts } from './court'
import { walkables } from './district'
import { groundParts } from './ground'

/** A part is floor when it is a thin slab whose top is no higher than a sidewalk step. */
const FLOOR_MAX_TOP = 0.2
const FLOOR_MAX_THICK = 0.3
const CELL = 4

interface Flat { top: number; x: number; z: number; hx: number; hz: number; cos: number; sin: number; disc: boolean }

/**
 * Height of the visible ground (the top of the drawn floor slabs) at a point. The physics floor is one flat
 * collider at y = 0 (sidewalks have their own steps), while the paving, the painted markings and the court
 * are drawn 1 to 3.5 cm above it: the avatar uses this to stand on what is drawn.
 */
export function createSurface(parts: readonly Part[]) {
  const cells = new Map<string, Flat[]>()
  for (const p of parts) {
    const top = p.pos[1] + p.size[1] / 2
    if (top > FLOOR_MAX_TOP || p.size[1] > FLOOR_MAX_THICK) continue
    const a = p.rot?.[1] ?? 0
    const f: Flat = { top, x: p.pos[0], z: p.pos[2], hx: p.size[0] / 2, hz: p.size[2] / 2, cos: Math.cos(a), sin: Math.sin(a), disc: p.shape === 'cyl' }
    const r = Math.hypot(f.hx, f.hz)
    for (let i = Math.floor((f.x - r) / CELL); i <= Math.floor((f.x + r) / CELL); i++) {
      for (let j = Math.floor((f.z - r) / CELL); j <= Math.floor((f.z + r) / CELL); j++) {
        const k = `${i},${j}`
        const list = cells.get(k)
        if (list) list.push(f)
        else cells.set(k, [f])
      }
    }
  }
  return (x: number, z: number): number => {
    let best = 0
    for (const f of cells.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`) ?? []) {
      if (f.top <= best) continue
      // into the part's own axes (three's rotation about +Y: local (x, z) → (x c + z s, -x s + z c))
      const dx = x - f.x, dz = z - f.z
      const lx = dx * f.cos - dz * f.sin, lz = dx * f.sin + dz * f.cos
      const inside = f.disc ? (lx / f.hx) ** 2 + (lz / f.hz) ** 2 <= 1 : Math.abs(lx) <= f.hx && Math.abs(lz) <= f.hz
      if (inside) best = f.top
    }
    return best
  }
}

let district: ((x: number, z: number) => number) | null = null
/** The district's visible ground, built on first use from the same parts the city draws. */
export const groundSurfaceAt = (x: number, z: number) => (district ??= createSurface([...groundParts(walkables), ...courtSurfaceParts()]))(x, z)
