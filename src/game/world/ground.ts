import { colors } from '../../design/tokens'
import type { Part } from './buildingKit'
import type { Walkable } from './district'
import { createRng } from './rng'
import { rect, type Rect } from './rect'

/** Highest the controller climbs without a ramp (Player: enableAutostep(0.3, …)). */
export const STEP_LIMIT = 0.3
const SIDEWALK_TOP = 0.12
const SURFACE_TOP = 0.01

const ASPHALT = '#403b47'
const SIDEWALK = '#8d8390'
const CURB = '#c2b8b0'
const PAVING = ['#85737c', '#8d7b84']
const ALLEY = '#5a5058'

/** Carriageway and sidewalks of a street (sidewalks along both long edges). */
function streetBands(w: Walkable) {
  const r = w.rect
  const walkW = w.axis === 'z' ? 2.5 : 1.5
  if (w.axis === 'z') {
    return { road: rect(r.x0 + walkW, r.z0, r.x1 - walkW, r.z1), walks: [rect(r.x0, r.z0, r.x0 + walkW, r.z1), rect(r.x1 - walkW, r.z0, r.x1, r.z1)] }
  }
  return { road: rect(r.x0, r.z0 + walkW, r.x1, r.z1 - walkW), walks: [rect(r.x0, r.z0, r.x1, r.z0 + walkW), rect(r.x0, r.z1 - walkW, r.x1, r.z1)] }
}

const slab = (tag: string, color: string, r: Rect, top: number, bottom = -0.1, layer: Part['layer'] = 'solid'): Part => ({
  tag, layer, color,
  pos: [(r.x0 + r.x1) / 2, (top + bottom) / 2, (r.z0 + r.z1) / 2],
  size: [r.x1 - r.x0, top - bottom, r.z1 - r.z0],
})
const disc = (tag: string, color: string, x: number, z: number, rx: number, rz: number, top: number, layer: Part['layer'] = 'solid'): Part => ({
  tag, layer, color, shape: 'cyl', pos: [x, top - 0.005, z], size: [rx * 2, 0.01, rz * 2],
})

/** Ground dressing for every walkable area: paving, roads, curbs, markings, manholes, puddles. */
export function groundParts(walkables: readonly Walkable[]): Part[] {
  const parts: Part[] = []
  const rng = createRng(404)
  for (const w of walkables) {
    const r = w.rect
    if (w.surface === 'plaza') {
      // large-format paving in soft bands, a darker border, the painted emblem in the middle
      const rows = 10
      const step = (r.z1 - r.z0) / rows
      for (let i = 0; i < rows; i++) parts.push(slab('paving', PAVING[i % 2]!, rect(r.x0, r.z0 + i * step, r.x1, r.z0 + (i + 1) * step), SURFACE_TOP))
      for (const b of [rect(r.x0, r.z0, r.x1, r.z0 + 0.8), rect(r.x0, r.z1 - 0.8, r.x1, r.z1), rect(r.x0, r.z0, r.x0 + 0.8, r.z1), rect(r.x1 - 0.8, r.z0, r.x1, r.z1)]) {
        parts.push(slab('paving', '#4f4249', b, SURFACE_TOP + 0.004))
      }
      parts.push(disc('emblem', '#3a3038', 0, -2, 5.2, 5.2, 0.02))
      parts.push(disc('emblem', colors.red, 0, -2, 4.6, 4.6, 0.025))
      parts.push(disc('emblem', '#3a3038', 0, -2, 4.0, 4.0, 0.03))
      parts.push(disc('emblem', colors.yellow, 0, -2, 1.2, 1.2, 0.035))
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * Math.PI * 2 + Math.PI / 4
        parts.push({ tag: 'emblem', layer: 'solid', color: colors.cream, pos: [Math.sin(a) * 2.6, 0.033, -2 + Math.cos(a) * 2.6], size: [0.35, 0.01, 2], rot: [0, a, 0] })
      }
    } else if (w.surface === 'road') {
      const { road, walks } = streetBands(w)
      parts.push(slab('asphalt', ASPHALT, road, SURFACE_TOP))
      for (const s of walks) {
        parts.push(slab('sidewalk', SIDEWALK, s, SIDEWALK_TOP))
        // curb on the road side of the sidewalk
        const curb = w.axis === 'z'
          ? (s.x0 === r.x0 ? rect(s.x1 - 0.18, s.z0, s.x1, s.z1) : rect(s.x0, s.z0, s.x0 + 0.18, s.z1))
          : (s.z0 === r.z0 ? rect(s.x0, s.z1 - 0.18, s.x1, s.z1) : rect(s.x0, s.z0, s.x1, s.z0 + 0.18))
        parts.push(slab('curb', CURB, curb, SIDEWALK_TOP + 0.01, SIDEWALK_TOP - 0.05))
      }
      // dashed centre line and zebra crossings at both ends of the street
      const along = w.axis === 'z' ? [r.z0, r.z1] as const : [r.x0, r.x1] as const
      const mid = w.axis === 'z' ? (r.x0 + r.x1) / 2 : (r.z0 + r.z1) / 2
      for (let t = along[0] + 6; t < along[1] - 6; t += 4) {
        parts.push(w.axis === 'z'
          ? slab('lane-mark', colors.yellow, rect(mid - 0.07, t, mid + 0.07, t + 2), 0.02, 0)
          : slab('lane-mark', colors.yellow, rect(t, mid - 0.07, t + 2, mid + 0.07), 0.02, 0))
      }
      for (const end of [along[0] + 2.5, along[1] - 2.5]) {
        const [a0, a1] = w.axis === 'z' ? [road.x0, road.x1] : [road.z0, road.z1]
        for (let u = a0 + 0.4; u < a1 - 0.3; u += 1) {
          parts.push(w.axis === 'z'
            ? slab('crosswalk', colors.cream, rect(u, end - 1.4, u + 0.5, end + 1.4), 0.02, 0)
            : slab('crosswalk', colors.cream, rect(end - 1.4, u, end + 1.4, u + 0.5), 0.02, 0))
        }
      }
      for (let i = 0; i < 3; i++) {
        const t = along[0] + (along[1] - along[0]) * (0.25 + 0.25 * i)
        const x = w.axis === 'z' ? mid + rng.range(-1.6, 1.6) : t
        const z = w.axis === 'z' ? t : mid + rng.range(-1.6, 1.6)
        parts.push(disc('manhole', '#1f1c24', x, z, 0.38, 0.38, 0.022))
        parts.push(disc('manhole', '#3a3640', x, z, 0.3, 0.3, 0.026))
      }
      for (let i = 0; i < 2; i++) {
        const t = rng.range(along[0] + 8, along[1] - 8)
        const off = rng.range(-1.2, 1.2)
        parts.push(w.axis === 'z'
          ? disc('puddle', '#39465f', mid + off, t, rng.range(0.6, 1.1), rng.range(0.9, 1.6), 0.018, 'puddle')
          : disc('puddle', '#39465f', t, mid + off, rng.range(0.9, 1.6), rng.range(0.6, 1.1), 0.018, 'puddle'))
      }
    } else if (w.surface === 'alley') {
      parts.push(slab('paving', ALLEY, r, SURFACE_TOP))
      const mid = (r.z0 + r.z1) / 2
      parts.push(slab('gutter', '#2a252c', rect(r.x0, mid - 0.15, r.x1, mid + 0.15), 0.015, 0))
      for (let i = 0; i < 3; i++) {
        parts.push(disc('puddle', '#39465f', rng.range(r.x0 + 4, r.x1 - 4), mid + rng.range(-1.5, 1.5), rng.range(0.8, 1.4), rng.range(0.5, 0.9), 0.018, 'puddle'))
      }
    } else {
      parts.push(slab('asphalt', '#36323d', r, SURFACE_TOP))
      for (let i = 0; i < 6; i++) {
        const x = rng.range(r.x0 + 2, r.x1 - 2)
        const z = rng.range(r.z0 + 2, r.z1 - 2)
        parts.push({ tag: 'crack', layer: 'solid', color: '#1d1b21', pos: [x, 0.012, z], size: [rng.range(1, 3), 0.004, 0.06], rot: [0, rng.range(0, Math.PI), 0] })
      }
      parts.push(disc('puddle', '#39465f', 6, -66, 1.4, 0.8, 0.018, 'puddle'))
    }
  }
  return parts
}

/** Footprints of the raised sidewalks (the controller steps up onto them). */
export function sidewalkSteps(walkables: readonly Walkable[]): { rect: Rect; height: number }[] {
  return walkables.filter((w) => w.surface === 'road').flatMap((w) => streetBands(w).walks.map((r) => ({ rect: r, height: SIDEWALK_TOP })))
}

/** A static box the player walks on, between two heights. */
export interface GroundBox { rect: Rect; bottom: number; top: number }

/**
 * Largest side (m) of a walking-surface collider. Rapier answers the controller's shape casts against a
 * box within a tolerance that grows with the box: 0.3 mm for 2 m, 11 mm for a 60 m sidewalk, 34 mm for
 * the 240 m ground slab. The controller then leaves the capsule up to 2 cm inside the ground, or above it.
 */
export const COLLIDER_TILE = 2

/** Cuts a rectangle into tiles no larger than `tile` on each side, covering it exactly. */
export function tileRect(r: Rect, tile = COLLIDER_TILE): Rect[] {
  const nx = Math.ceil((r.x1 - r.x0) / tile - 1e-9)
  const nz = Math.ceil((r.z1 - r.z0) / tile - 1e-9)
  const out: Rect[] = []
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < nz; j++) {
      out.push(rect(r.x0 + ((r.x1 - r.x0) * i) / nx, r.z0 + ((r.z1 - r.z0) * j) / nz, r.x0 + ((r.x1 - r.x0) * (i + 1)) / nx, r.z0 + ((r.z1 - r.z0) * (j + 1)) / nz))
    }
  }
  return out
}

/**
 * The colliders of the walking surfaces. The ground is a plane at y = 0 (exact for any cast, where a box
 * that size is not), and the sidewalk steps are tiles of at most COLLIDER_TILE.
 */
export function physicsGround(walkables: readonly Walkable[]): { plane: boolean; boxes: GroundBox[] } {
  return {
    plane: true,
    boxes: sidewalkSteps(walkables).flatMap((s) => tileRect(s.rect).map((t) => ({ rect: t, bottom: 0, top: s.height }))),
  }
}
