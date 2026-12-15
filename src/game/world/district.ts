import type { SectionId } from '../../data/portfolio'
import type { Zone } from '../interaction/zones'
import { BALL_ZONE } from './court'
import { rect, type Rect } from './rect'

/**
 * District layout as data (metres; +X east, −Z north; ground at y = 0).
 * district.test.ts checks it like a level designer would: closed, reachable, no overlapping prompts.
 *
 *              court lot (Phase 4)          z −84…−60
 *                    │ main street          x −6…6
 *   W1/W2  ┤ hobbies ├ E2
 *   about  ┤ PLAZA   ├ projects             plaza x,z −15…15
 *   west street ── education/journey · experience/skills ── east alley
 *                  contact (south)
 */

export const CAPSULE_RADIUS = 0.3
export const SPAWN_XZ = { x: 0, z: 4 }
/** Interaction point distance in front of a landmark door. */
export const DOOR_FRONT = 1.7

export type Facing = 'N' | 'S' | 'E' | 'W'
export const FACING_NORMAL: Record<Facing, { x: number; z: number }> = {
  N: { x: 0, z: -1 }, S: { x: 0, z: 1 }, E: { x: 1, z: 0 }, W: { x: -1, z: 0 },
}

export interface Walkable {
  id: 'plaza' | 'main-street' | 'east-alley' | 'west-street' | 'court-lot'
  rect: Rect
  surface: 'plaza' | 'road' | 'alley' | 'lot'
  /** Road axis for streets: carriageway in the middle, sidewalks along the sides. */
  axis?: 'x' | 'z'
}

export const walkables: readonly Walkable[] = [
  { id: 'plaza', rect: rect(-15, -15, 15, 15), surface: 'plaza' },
  { id: 'main-street', rect: rect(-6, -60, 6, -15), surface: 'road', axis: 'z' },
  { id: 'east-alley', rect: rect(15, -3, 48, 3), surface: 'alley', axis: 'x' },
  { id: 'west-street', rect: rect(-50, -5, -15, 5), surface: 'road', axis: 'x' },
  { id: 'court-lot', rect: rect(-16, -84, 16, -60), surface: 'lot' },
]

export interface Building {
  id: string
  rect: Rect
  height: number
  seed: number
  section?: SectionId
  /** Landmark entrance on the facade, at ground level. */
  door?: { x: number; z: number; facing: Facing }
  /** Facade kept blank (no windows) for a street-art mural. */
  mural?: Facing
}

const landmark = (section: SectionId, r: Rect, height: number, door: Building['door'] & object, seed: number): Building => ({
  id: section, section, rect: r, height, door, seed,
})
const filler = (id: string, r: Rect, height: number, seed: number, mural?: Facing): Building => ({ id, rect: r, height, seed, ...(mural ? { mural } : {}) })

export const buildings: readonly Building[] = [
  // plaza, north side (either side of the main street)
  landmark('about', rect(-18, -27, -6, -15), 12, { x: -9.5, z: -15, facing: 'S' }, 11),
  landmark('projects', rect(6, -27, 18, -15), 14, { x: 9.5, z: -15, facing: 'S' }, 12),
  // plaza, west side (either side of the west street)
  landmark('education', rect(-27, -15, -15, -5), 11, { x: -15, z: -9.5, facing: 'E' }, 13),
  landmark('journey', rect(-27, 5, -15, 15), 10, { x: -15, z: 9.5, facing: 'E' }, 14),
  // plaza, east side (either side of the alley)
  landmark('experience', rect(15, -15, 27, -3), 13, { x: 15, z: -9.5, facing: 'W' }, 15),
  landmark('skills', rect(15, 3, 27, 15), 12, { x: 15, z: 9.5, facing: 'W' }, 16),
  // plaza, south side: the contact building closes the view behind the spawn
  landmark('contact', rect(-6, 15, 6, 27), 15, { x: 0, z: 15, facing: 'N' }, 17),
  // main street: a sports shop on the way to the court
  landmark('hobbies', rect(6, -42, 18, -27), 11, { x: 6, z: -34.5, facing: 'W' }, 18),

  filler('plaza-nw', rect(-27, -27, -18, -15), 16, 21),
  filler('plaza-ne', rect(18, -27, 27, -15), 9, 22),
  filler('plaza-sw', rect(-27, 15, -6, 27), 13, 23, 'N'),
  filler('plaza-se', rect(6, 15, 27, 27), 11, 24),
  filler('main-w1', rect(-18, -42, -6, -27), 15, 25),
  filler('main-w2', rect(-18, -60, -6, -42), 10, 26),
  filler('main-e2', rect(6, -60, 18, -42), 13, 27),
  filler('alley-n', rect(27, -15, 48, -3), 14, 28),
  filler('alley-s', rect(27, 3, 48, 15), 10, 29),
  filler('alley-end', rect(48, -15, 54, 15), 12, 30, 'W'),
  filler('west-n', rect(-50, -17, -27, -5), 12, 31),
  filler('west-s', rect(-50, 5, -27, 17), 14, 32),
  filler('west-end', rect(-56, -17, -50, 17), 11, 33, 'E'),
  filler('lot-w', rect(-28, -84, -18, -60), 12, 34),
  filler('lot-w-corner', rect(-18, -84, -16, -60), 12, 35),
  filler('lot-e', rect(16, -84, 28, -60), 10, 36),
  filler('lot-n', rect(-28, -94, 28, -84), 16, 37, 'S'),
]

export const landmarks = buildings.filter((b): b is Building & { section: SectionId; door: NonNullable<Building['door']> } =>
  !!b.section && !!b.door)

/** "Recherche alternance" poster on the wall next to the contact building (opens CV & Contact). */
export const POSTER = { pos: [5.55, 1.75, 14.94] as [number, number, number], size: [1.4, 1.9] as [number, number], rotY: Math.PI }

export const zones: readonly Zone[] = [
  ...landmarks.map((l) => {
    const n = FACING_NORMAL[l.door.facing]
    return { id: l.section, x: l.door.x + n.x * DOOR_FRONT, z: l.door.z + n.z * DOOR_FRONT }
  }),
  { id: 'contact', key: 'contact-poster', x: POSTER.pos[0], z: 13.3 },
  { id: 'ball', key: 'ball', x: BALL_ZONE.x, z: BALL_ZONE.z },
]

/** Where the main street opens onto the court lot. */
export const COURT_GATE = { x: 0, z: -63 }

/** Building footprints the player collides with (props add theirs in props.ts). */
export function buildingBlockers(): Rect[] {
  return buildings.map((b) => b.rect)
}
