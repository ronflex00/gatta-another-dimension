import { Euler, Quaternion, Vector3 } from 'three'
import { colors } from '../../design/tokens'
import { identity } from '../../data/portfolio'
import type { Part } from './buildingKit'
import { POSTER, walkables } from './district'
import { sidewalkSteps } from './ground'
import { contains, rect, type Rect } from './rect'

export { POSTER }

/**
 * Personal set pieces (Phase 3.5): Senegal at the Parcours building, the job-search poster,
 * the hobby corner outside the Loisirs shop, the LED ticker near Projets and the alley cat.
 * Each fixture is a small model in local space (front +z, or +x for the car), placed in the
 * world once; its parts are merged into the static city (no extra draw call).
 */

const Q = Math.PI / 2
const METAL = '#2b2730'
const GOLD = '#d6a642'
const WOOD = '#9a6a42'
const GLASS = '#2b3a4a'

const p = (tag: string, color: string, pos: Part['pos'], size: Part['size'], extra: Partial<Part> = {}): Part => ({
  tag, layer: 'solid', color, pos, size, ...extra,
})

export interface Fixture {
  id: string
  x: number
  z: number
  /** Ground height (sidewalks are raised). */
  y: number
  rotY: number
  parts: Part[]
  /** World-space parts. */
  worldParts: Part[]
  /** World-space collision boxes on the ground plane, with their height. */
  colliders: { rect: Rect; height: number }[]
}

const UP = new Vector3(0, 1, 0)

/** Moves local parts into the world: rotate about Y, then translate. */
export function placeParts(parts: readonly Part[], x: number, y: number, z: number, rotY: number): Part[] {
  const q = new Quaternion().setFromAxisAngle(UP, rotY)
  return parts.map((part) => {
    const v = new Vector3(...part.pos).applyQuaternion(q).add(new Vector3(x, y, z))
    const local = new Quaternion().setFromEuler(new Euler(...(part.rot ?? [0, 0, 0])))
    const e = new Euler().setFromQuaternion(q.clone().multiply(local))
    return { ...part, pos: [v.x, v.y, v.z], rot: [e.x, e.y, e.z] }
  })
}

/** A local box (w along x, d along z, centred on lx, lz) turned by a quarter-turn multiple. */
function localRect(x: number, z: number, rotY: number, lx: number, lz: number, w: number, d: number): Rect {
  const c = Math.round(Math.cos(rotY))
  const s = Math.round(Math.sin(rotY))
  const cx = x + c * lx + s * lz
  const cz = z - s * lx + c * lz
  const turned = Math.abs(s) === 1
  const hx = (turned ? d : w) / 2
  const hz = (turned ? w : d) / 2
  return rect(cx - hx, cz - hz, cx + hx, cz + hz)
}

interface FixtureDef {
  id: string
  x: number
  z: number
  rotY: number
  parts: () => Part[]
  /** Local collision boxes [lx, lz, w, d, height]; default: one box of `size`. */
  colliders: [number, number, number, number, number][]
}

// ——— models ———

const BAOBAB = (): Part[] => {
  const bark = '#8b776a'
  const out: Part[] = [
    p('ring', '#6b5a55', [0, 0.15, 0], [1.6, 0.3, 1.6], { shape: 'cyl' }),
    p('soil', '#3a2c2a', [0, 0.305, 0], [1.45, 0.02, 1.45], { shape: 'cyl' }),
    // the bottle-shaped trunk, thick and short
    p('trunk', bark, [0, 1.0, 0], [1.3, 1.4, 1.3], { shape: 'cyl' }),
    p('trunk', '#7f6b5f', [0, 2.3, 0], [1.15, 1.2, 1.15], { shape: 'cyl' }),
    p('trunk', bark, [0, 3.35, 0], [0.9, 0.9, 0.9], { shape: 'cyl' }),
    p('trunk', '#7f6b5f', [0, 4.05, 0], [0.6, 0.6, 0.6], { shape: 'cyl' }),
  ]
  // stubby branches spreading like roots in the sky, tufts of leaves, a few hanging fruits
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3
    const tilt = 0.85 + (i % 2) * 0.25
    const len = 1.5 + (i % 3) * 0.2
    const dir = new Vector3(Math.cos(a) * Math.sin(tilt), Math.cos(tilt), Math.sin(a) * Math.sin(tilt))
    const base = new Vector3(Math.cos(a) * 0.15, 4.2, Math.sin(a) * 0.15)
    const mid = base.clone().addScaledVector(dir, len / 2)
    const tip = base.clone().addScaledVector(dir, len)
    const axis = new Vector3(dir.z, 0, -dir.x).normalize()
    const e = new Euler().setFromQuaternion(new Quaternion().setFromAxisAngle(axis, Math.acos(dir.y)))
    out.push(p('branch', bark, [mid.x, mid.y, mid.z], [0.22, len, 0.22], { shape: 'cyl', rot: [e.x, e.y, e.z] }))
    out.push(p('leaves', i % 2 ? '#6f8f45' : '#87a556', [tip.x, tip.y + 0.15, tip.z], [1.2, 0.5, 1.2], { shape: 'ball' }))
    if (i % 2 === 0) {
      out.push(p('stalk', '#5b4a3e', [mid.x, mid.y - 0.3, mid.z], [0.02, 0.4, 0.02]))
      out.push(p('fruit', '#b9a27a', [mid.x, mid.y - 0.6, mid.z], [0.14, 0.26, 0.14], { shape: 'ball' }))
    }
  }
  return out
}

/** "Car rapide": a simplified, original take on Dakar's painted minibuses (front along +x). */
const CAR_RAPIDE = (): Part[] => {
  const blue = '#2c64b0'
  const yellow = '#f0c02e'
  const out: Part[] = []
  for (const x of [-1.45, 1.45]) for (const z of [-0.82, 0.82]) {
    out.push(p('tyre', '#18161c', [x, 0.35, z], [0.7, 0.24, 0.7], { shape: 'cyl', rot: [Q, 0, 0] }))
    out.push(p('hub', '#c9c2b8', [x, 0.35, z * 1.02], [0.3, 0.24, 0.3], { shape: 'cyl', rot: [Q, 0, 0] }))
  }
  out.push(
    p('body', blue, [-0.15, 0.85, 0], [4.2, 0.75, 1.86]),
    p('nose', blue, [2.1, 0.8, 0], [0.4, 0.62, 1.7]),
    p('bumper', '#d8d2c8', [2.25, 0.5, 0], [0.1, 0.16, 1.8]),
    p('bumper', '#d8d2c8', [-2.24, 0.5, 0], [0.1, 0.16, 1.8]),
    p('grille', '#1d1a22', [2.28, 0.84, 0], [0.04, 0.3, 0.9]),
    ...[-0.65, 0.65].map((z) => p('headlight', '#fff1c9', [2.28, 0.84, z], [0.04, 0.16, 0.24], { layer: 'lit' })),
    ...[-0.75, 0.75].map((z) => p('taillight', '#ff4a3d', [-2.27, 0.95, z], [0.04, 0.14, 0.18], { layer: 'lit' })),
    p('stripe', colors.red, [-0.15, 1.24, 0], [4.22, 0.08, 1.88]),
    p('cabin', yellow, [-0.25, 1.67, 0], [4.0, 0.9, 1.8]),
    p('windshield', GLASS, [1.77, 1.68, 0], [0.06, 0.7, 1.6], { rot: [0, 0, 0.25] }),
    p('roof', '#f2ead8', [-0.25, 2.16, 0], [4.1, 0.08, 1.84]),
    ...[-0.91, 0.91].flatMap((z) => [1.15, 0.3, -0.55, -1.4].map((x) => p('window', GLASS, [x, 1.72, z], [0.72, 0.5, 0.04]))),
    ...[-0.97, 0.97].map((z) => p('mirror', '#1d1a22', [1.82, 1.45, z], [0.06, 0.18, 0.06])),
    // roof rack, luggage and the rear ladder
    ...[-0.8, 0.8].map((z) => p('rack', METAL, [-0.35, 2.32, z], [3.6, 0.05, 0.05])),
    ...[-1.9, -0.9, 0.1, 1.1].map((x) => p('rack', METAL, [x, 2.3, 0], [0.05, 0.05, 1.6])),
    p('luggage', '#b5583c', [-0.9, 2.5, 0.2], [0.9, 0.35, 0.8]),
    p('luggage', '#2f8a6f', [0.25, 2.47, -0.3], [0.6, 0.3, 0.6]),
    p('strap', colors.cream, [-0.9, 2.5, 0.2], [0.06, 0.37, 0.82]),
    ...[-0.35, 0.35].map((z) => p('ladder', METAL, [-2.29, 1.45, z], [0.04, 1.6, 0.04])),
    ...[0.9, 1.2, 1.5, 1.8, 2.1].map((y) => p('rung', METAL, [-2.29, y, 0], [0.04, 0.04, 0.7])),
  )
  return out
}

const DUMPSTER = (): Part[] => [
  p('rim', '#264a40', [0, 0.2, 0], [1.76, 0.1, 1.06]),
  p('body', '#2f5d50', [0, 0.62, 0], [1.7, 0.95, 1.0]),
  ...[-0.43, 0.43].map((x) => p('lid', '#1f3b33', [x, 1.13, 0], [0.84, 0.06, 1.04], { rot: [0.06, 0, 0] })),
  p('bar', METAL, [0, 0.98, 0.51], [1.74, 0.06, 0.04]),
  ...[-0.7, 0.7].flatMap((x) => [-0.4, 0.4].map((z) => p('wheel', '#18161c', [x, 0.08, z], [0.16, 0.08, 0.16], { shape: 'cyl', rot: [Q, 0, 0] }))),
]

const ARCADE = (): Part[] => [
  p('cabinet', '#4b2f7a', [0, 0.875, -0.1], [0.72, 1.75, 0.55]),
  p('side-art', colors.red, [0, 1.18, -0.1], [0.74, 0.1, 0.57]),
  p('side-art', colors.yellow, [0, 1.3, -0.1], [0.74, 0.05, 0.57]),
  p('marquee', '#ffd23f', [0, 1.72, 0.2], [0.72, 0.22, 0.12], { layer: 'lit' }),
  p('bezel', '#141218', [0, 1.36, 0.19], [0.66, 0.55, 0.02], { rot: [-0.2, 0, 0] }),
  p('screen', '#5fd8ff', [0, 1.36, 0.205], [0.54, 0.43, 0.02], { layer: 'lit', rot: [-0.2, 0, 0] }),
  p('panel', '#2b2234', [0, 0.98, 0.2], [0.72, 0.08, 0.28], { rot: [0.3, 0, 0] }),
  p('stick', '#141218', [-0.15, 1.06, 0.2], [0.02, 0.1, 0.02], { shape: 'cyl' }),
  p('knob', colors.red, [-0.15, 1.12, 0.2], [0.07, 0.07, 0.07], { shape: 'ball' }),
  p('button', colors.yellow, [0.06, 1.04, 0.2], [0.05, 0.03, 0.05], { shape: 'cyl' }),
  p('button', colors.cyan, [0.16, 1.04, 0.2], [0.05, 0.03, 0.05], { shape: 'cyl' }),
  p('kick', '#141218', [0, 0.3, 0.18], [0.72, 0.2, 0.02]),
]

/** Speakers, a boombox and an American football resting on top. */
const SOUND = (): Part[] => {
  const out: Part[] = []
  for (const x of [-0.22, 0.22]) {
    out.push(p('speaker', '#141218', [x, 0.375, 0], [0.42, 0.75, 0.42]))
    out.push(p('woofer', '#4a4652', [x, 0.27, 0.215], [0.3, 0.02, 0.3], { shape: 'cyl', rot: [Q, 0, 0] }))
    out.push(p('tweeter', '#6e6a78', [x, 0.6, 0.215], [0.12, 0.02, 0.12], { shape: 'cyl', rot: [Q, 0, 0] }))
  }
  out.push(
    p('boombox', '#c9c4cf', [-0.22, 0.87, 0], [0.4, 0.24, 0.18]),
    ...[-0.33, -0.11].map((x) => p('cone', '#2b2730', [x, 0.87, 0.095], [0.13, 0.02, 0.13], { shape: 'cyl', rot: [Q, 0, 0] })),
    p('deck', colors.cyan, [-0.22, 0.95, 0.092], [0.1, 0.04, 0.01], { layer: 'lit' }),
    p('handle', METAL, [-0.22, 1.03, 0], [0.3, 0.03, 0.03]),
    p('football', '#7a3e1d', [0.22, 0.84, 0], [0.18, 0.18, 0.3], { shape: 'ball', rot: [0, 0.4, 0] }),
    p('laces', colors.cream, [0.22, 0.93, 0], [0.02, 0.01, 0.12], { rot: [0, 0.4, 0] }),
  )
  return out
}

const EASEL = (): Part[] => [
  ...[-0.28, 0.28].map((x) => p('leg', WOOD, [x, 0.84, 0.08], [0.05, 1.7, 0.05], { rot: [-0.1, 0, x > 0 ? -0.12 : 0.12] })),
  p('leg', WOOD, [0, 0.78, -0.06], [0.05, 1.6, 0.05], { rot: [0.3, 0, 0] }),
  p('tray', WOOD, [0, 0.8, 0.14], [0.7, 0.04, 0.12]),
  p('canvas', colors.cream, [0, 1.27, 0.12], [0.7, 0.9, 0.04], { rot: [-0.1, 0, 0] }),
  p('pot', colors.red, [-0.25, 0.07, 0.2], [0.12, 0.14, 0.12], { shape: 'cyl' }),
  p('pot', colors.cyan, [-0.1, 0.07, 0.24], [0.12, 0.14, 0.12], { shape: 'cyl' }),
  p('pot', colors.yellow, [0.22, 0.07, 0.22], [0.12, 0.14, 0.12], { shape: 'cyl' }),
]

const TICKER_FRAME = (): Part[] => [
  ...[-1.3, 1.3].flatMap((x) => [
    p('plate', METAL, [x, 0.03, 0], [0.3, 0.06, 0.3], { shape: 'cyl' }),
    p('post', METAL, [x, 1.55, 0], [0.12, 3.1, 0.12], { shape: 'cyl' }),
  ]),
  p('housing', '#141218', [0, 2.8, 0], [2.8, 0.7, 0.24]),
  p('trim', colors.yellow, [0, 3.17, 0], [2.84, 0.05, 0.26]),
]

const CAT_CRATES = (): Part[] => [
  p('crate', '#a8784a', [0, 0.35, 0], [0.78, 0.7, 0.78]),
  p('slat', '#8c623b', [0, 0.35, 0.392], [0.78, 0.08, 0.01]),
  p('crate', '#bf8a57', [0.02, 0.975, -0.02], [0.62, 0.55, 0.62], { rot: [0, 0.2, 0] }),
  p('blanket', colors.red, [0.02, 1.265, -0.02], [0.5, 0.03, 0.46], { rot: [0, 0.2, 0] }),
  p('blanket-band', colors.yellow, [0.02, 1.267, -0.02], [0.5, 0.03, 0.08], { rot: [0, 0.2, 0] }),
]

const FLAG_MAST = (): Part[] => [
  p('base', '#3a3540', [0, 0.15, 0], [0.34, 0.3, 0.34], { shape: 'cyl' }),
  p('pole', '#d9d4dc', [0, 3.8, 0], [0.09, 7.0, 0.09], { shape: 'cyl' }),
  p('finial', GOLD, [0, 7.36, 0], [0.16, 0.16, 0.16], { shape: 'ball' }),
  p('cleat', METAL, [0, 1.2, 0.06], [0.04, 0.16, 0.04]),
]

/** Where each fixture stands (level design: see personal.test.ts for the clearance checks). */
const DEFS: FixtureDef[] = [
  // Parcours: the mast in the plaza corner in front of the building, the baobab on the small square
  { id: 'flag-mast', x: -13.6, z: 13.4, rotY: 0, parts: FLAG_MAST, colliders: [[0, 0, 0.34, 0.34, 7.3]] },
  { id: 'baobab', x: -11, z: 4.5, rotY: 0, parts: BAOBAB, colliders: [[0, 0, 1.6, 1.6, 4.5]] },
  // the car rapide parked on the west street, on the Parcours side
  { id: 'car-rapide', x: -30, z: 2.4, rotY: 0, parts: CAR_RAPIDE, colliders: [[0, 0, 4.6, 2.0, 2.3]] },
  // GATTA-tagged dumpster in the alley
  { id: 'dumpster', x: 27.5, z: -2.35, rotY: 0, parts: DUMPSTER, colliders: [[0, 0, 1.8, 1.1, 1.2]] },
  // hobby corner outside the Loisirs shop (video games, music + NFL, design & art)
  { id: 'arcade', x: 5.5, z: -31.2, rotY: -Q, parts: ARCADE, colliders: [[0, 0, 0.8, 0.75, 1.9]] },
  { id: 'sound', x: 5.5, z: -37.4, rotY: -Q, parts: SOUND, colliders: [[0, 0, 0.9, 0.6, 1.1]] },
  { id: 'easel', x: 4.6, z: -28.3, rotY: 0, parts: EASEL, colliders: [[0, 0, 0.8, 0.6, 1.8]] },
  // LED panel between the plaza and Projets: only its two posts collide
  { id: 'ticker', x: 4.2, z: -12.6, rotY: 0, parts: TICKER_FRAME, colliders: [[-1.3, 0, 0.3, 0.3, 3.2], [1.3, 0, 0.3, 0.3, 3.2]] },
  // the easter egg's bed at the alley's dead end
  { id: 'cat-crates', x: 46.8, z: 2.3, rotY: 0, parts: CAT_CRATES, colliders: [[0, 0, 0.8, 0.8, 1.3]] },
]

const steps = sidewalkSteps(walkables)
const groundAt = (x: number, z: number) => steps.find((s) => contains(s.rect, x, z))?.height ?? 0

export const fixtures: readonly Fixture[] = DEFS.map((d) => {
  const y = groundAt(d.x, d.z)
  const parts = d.parts()
  return {
    id: d.id, x: d.x, z: d.z, y, rotY: d.rotY, parts,
    worldParts: placeParts(parts, d.x, y, d.z, d.rotY),
    colliders: d.colliders.map(([lx, lz, w, dd, h]) => ({ rect: localRect(d.x, d.z, d.rotY, lx, lz, w, dd), height: h + y })),
  }
})

/** Bounds of a fixture's colliders. */
export function fixtureFootprint(f: Fixture): Rect {
  const rs = f.colliders.map((c) => c.rect)
  return rect(Math.min(...rs.map((r) => r.x0)), Math.min(...rs.map((r) => r.z0)), Math.max(...rs.map((r) => r.x1)), Math.max(...rs.map((r) => r.z1)))
}

export function fixtureBlockers(): Rect[] {
  return fixtures.flatMap((f) => f.colliders.map((c) => c.rect))
}

const fixture = (id: string) => fixtures.find((f) => f.id === id)!

// ——— flags (cloth drawn by Flags.tsx, waving in the vertex shader) ———

export interface FlagCloth {
  id: string
  /** Top of the hoist edge (world). */
  hoist: [number, number, number]
  /** Width (fly) × height, metres; 2:3 like the real flag. */
  size: [number, number]
  /** Direction the cloth flies: 0 = +x. */
  rotY: number
}

export const FLAGS: readonly FlagCloth[] = [
  { id: 'mast', hoist: [-13.6 + 0.05, 7.1, 13.4], size: [1.8, 1.2], rotY: 0 },
  { id: 'facade', hoist: [-14.84 + 0.03, 6.15, 5.7], size: [1.05, 0.7], rotY: 0 },
]

/** Wall-mounted hardware: the facade flag staff and the poster frame and light. */
export function wallParts(): Part[] {
  const [px, py, pz] = POSTER.pos
  const [pw, ph] = POSTER.size
  const z = pz + 0.02
  return [
    p('staff', '#d9d4dc', [-14.84, 5.5, 5.7], [0.05, 1.6, 0.05], { shape: 'cyl' }),
    p('finial', GOLD, [-14.84, 6.33, 5.7], [0.08, 0.08, 0.08], { shape: 'ball' }),
    ...[5.0, 6.0].map((y) => p('bracket', METAL, [-14.92, y, 5.7], [0.16, 0.05, 0.05])),
    // poster frame, then a small lamp so it reads at dusk
    p('frame', '#141218', [px, py + ph / 2 + 0.03, z], [pw + 0.12, 0.06, 0.05]),
    p('frame', '#141218', [px, py - ph / 2 - 0.03, z], [pw + 0.12, 0.06, 0.05]),
    p('frame', '#141218', [px - pw / 2 - 0.03, py, z], [0.06, ph, 0.05]),
    p('frame', '#141218', [px + pw / 2 + 0.03, py, z], [0.06, ph, 0.05]),
    p('lamp-arm', METAL, [px, py + ph / 2 + 0.35, pz - 0.15], [0.04, 0.04, 0.3]),
    p('lamp', '#fff1c9', [px, py + ph / 2 + 0.32, pz - 0.3], [0.5, 0.05, 0.1], { layer: 'lit' }),
  ]
}

/** Every static part of the personal touches, in world space. */
export function personalParts(): Part[] {
  return [...fixtures.flatMap((f) => f.worldParts), ...wallParts()]
}

// ——— decals painted into the mural atlas ———

export type ArtKind = 'glyph' | 'poster' | 'car' | 'canvas' | 'wax'
/** Wordless street-art pieces. */
export type Glyph = 'face' | 'figure' | 'chevrons' | 'emblem'

export interface ArtQuad {
  id: string
  art: ArtKind
  glyph?: Glyph
  pos: [number, number, number]
  size: [number, number]
  rotY: number
  /** Lean back from vertical (radians): the normal turns towards +y. */
  tilt?: number
  text?: string
}

/** Local point of a fixture to world. */
function fixturePoint(id: string, lx: number, ly: number, lz: number): [number, number, number] {
  const f = fixture(id)
  const v = new Vector3(lx, ly, lz).applyAxisAngle(UP, f.rotY)
  return [f.x + v.x, f.y + v.y, f.z + v.z]
}

/** The journey building's awning (buildingKit) as [centre, size, slope] for the wax overlay. */
const JOURNEY_AWNING = { pos: [-14.3, 2.95, 9.5] as const, depth: 1.3, width: 7.6, slope: 0.28, thick: 0.06 }

export function personalArt(): ArtQuad[] {
  const car = fixture('car-rapide')
  const a = JOURNEY_AWNING
  const lift = a.thick / 2 + 0.006
  return [
    // street art without words (Phase 6): an abstract character on the dumpster and on a roller
    // shutter, a chevron band on the back of the court sign, a ball emblem on the court floor
    { id: 'piece-dumpster', art: 'glyph', glyph: 'face', pos: fixturePoint('dumpster', 0, 0.6, 0.506), size: [1.5, 0.62], rotY: 0 },
    { id: 'piece-shutter', art: 'glyph', glyph: 'figure', pos: [-5.865, 1.5, -45.6], size: [3.4, 1.5], rotY: Q },
    { id: 'band-court', art: 'glyph', glyph: 'chevrons', pos: [0, 5.45, -60.99], size: [6.4, 0.62], rotY: Math.PI },
    // lies flat on the court floor inside the centre half-circle (tilt 90°)
    { id: 'emblem-floor', art: 'glyph', glyph: 'emblem', pos: [0, 0.033, -66.72], size: [1.5, 1.5], rotY: 0, tilt: Q },
    { id: 'poster', art: 'poster', pos: POSTER.pos, size: POSTER.size, rotY: POSTER.rotY },
    ...[1, -1].map((side): ArtQuad => ({
      id: `car-${side > 0 ? 'right' : 'left'}`, art: 'car',
      pos: [car.x - 0.15, car.y + 0.85, car.z + side * 0.935], size: [3.9, 0.6], rotY: side > 0 ? 0 : Math.PI,
    })),
    {
      id: 'easel-canvas', art: 'canvas',
      pos: fixturePoint('easel', 0, 1.27 + 0.021 * Math.sin(0.1), 0.12 + 0.021 * Math.cos(0.1)), size: [0.64, 0.84], rotY: 0, tilt: 0.1,
    },
    {
      id: 'wax-awning', art: 'wax',
      pos: [a.pos[0] + Math.sin(a.slope) * lift, a.pos[1] + Math.cos(a.slope) * lift, a.pos[2]],
      size: [a.width, a.depth], rotY: Q, tilt: Q - a.slope,
    },
  ]
}

// ——— LED ticker ———

export const TICKER = {
  pos: [fixture('ticker').x, 2.8, fixture('ticker').z] as [number, number, number],
  /** Two faces, 0.125 m either side of the housing's centre. */
  offset: 0.125,
  size: [2.6, 0.5] as [number, number],
}

/** The project titles, without the owner's name (this portfolio shows as « ANOTHER DIMENSION »). */
export function tickerText(titles: readonly string[]): string {
  const owner = new RegExp(`^${identity.shortName}\\s*[—:–-]\\s*`, 'i')
  return titles.map((t) => t.replace(owner, '').toUpperCase()).join('   •   ') + '   •   '
}

// ——— the alley cat ———

export const CAT = { pos: [46.8, 1.28, 2.3] as [number, number, number], rotY: -2.2 }
export const CAT_WAKE = 2.8
export const CAT_SLEEP = 4.5
const NAP_DELAY = 2

export interface CatState {
  mode: 'sleep' | 'awake'
  /** Seconds the player has been out of range while awake. */
  away: number
  /** Head lift, 0 (asleep) … 1 (awake). */
  look: number
}

export const catStart = (): CatState => ({ mode: 'sleep', away: 0, look: 0 })

/** Wakes when the player comes within CAT_WAKE; naps again after NAP_DELAY s beyond CAT_SLEEP. */
export function stepCat(s: CatState, dist: number, dt: number): CatState {
  let { mode, away } = s
  if (mode === 'sleep' && dist < CAT_WAKE) {
    mode = 'awake'
    away = 0
  } else if (mode === 'awake') {
    away = dist > CAT_SLEEP ? away + dt : 0
    if (away > NAP_DELAY) mode = 'sleep'
  }
  const target = mode === 'awake' ? 1 : 0
  const look = s.look + (target - s.look) * (1 - Math.exp(-6 * dt))
  return { mode, away, look }
}
