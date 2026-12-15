import { colors } from '../../design/tokens'
import type { Part } from './buildingKit'
import { walkables } from './district'
import { sidewalkSteps } from './ground'
import { createRng } from './rng'
import { contains, rect, type Rect } from './rect'

/**
 * Street furniture as data: where each prop stands, its collision footprint and its model
 * (coloured parts in local space, origin on the ground at the footprint centre).
 * Props.tsx draws one InstancedMesh per kind and layer; props.test.ts checks that nothing
 * blocks a prompt, the spawn or the path to the court.
 */

export const PROP_KINDS = ['lamp', 'bench', 'bin', 'bollard', 'barrier', 'bike', 'crate', 'planter', 'tree'] as const
export type PropKind = (typeof PROP_KINDS)[number]

/** Local collision box [width along x, height, depth along z]. */
export const PROP_SIZE: Record<PropKind, [number, number, number]> = {
  lamp: [0.3, 4.5, 0.3],
  bench: [2.0, 0.9, 0.7],
  bin: [0.56, 1.0, 0.56],
  bollard: [0.26, 0.9, 0.26],
  barrier: [2.0, 1.0, 0.4],
  bike: [1.7, 1.0, 0.5],
  crate: [0.8, 1.35, 0.8],
  planter: [0.7, 1.1, 0.7],
  tree: [1.4, 4.6, 1.4],
}

export interface Prop {
  kind: PropKind
  x: number
  z: number
  /** Quarter turns (any angle for square footprints), so footprints stay axis-aligned rectangles. */
  rotY: number
  /** Ground height under the prop (sidewalks are raised). */
  y: number
}

const Q = Math.PI / 2

/** World footprint of a prop (its collider seen from above). */
export function propFootprint(p: Prop): Rect {
  const [w, , d] = PROP_SIZE[p.kind]
  const turned = Math.abs(Math.sin(p.rotY)) > 0.5
  const hx = (turned ? d : w) / 2
  const hz = (turned ? w : d) / 2
  return rect(p.x - hx, p.z - hz, p.x + hx, p.z + hz)
}

/**
 * Hand-placed anchors (level design), with a seeded choice of clutter in the alley and the lot.
 * Lamps: the arm points along local +x, towards the road.
 */
export function generateProps(): Prop[] {
  const rng = createRng(909)
  const out: Prop[] = []
  const steps = sidewalkSteps(walkables)
  const add = (kind: PropKind, x: number, z: number, rotY = 0) =>
    out.push({ kind, x, z, rotY, y: steps.find((s) => contains(s.rect, x, z))?.height ?? 0 })

  // plaza: four lamps, benches facing the emblem and the contact building, trees framing the side streets
  // (north lamps sit in the corners so they never hide the landmark signs seen from the spawn)
  add('lamp', -8, 8, 0)
  add('lamp', 8, 8, Math.PI)
  add('lamp', -12, -12, -Math.PI / 4)
  add('lamp', 12, -12, (-3 * Math.PI) / 4)
  add('bench', -8.6, -2, Q)
  add('bench', 8.6, -2, -Q)
  add('bench', -4, 10, Math.PI)
  add('bench', 4, 10, Math.PI)
  // (the fourth corner, in front of Parcours, holds the baobab: see personal.ts)
  for (const [x, z] of [[-11, -4.5], [11, 4.5], [11, -4.5]] as const) add('tree', x, z)
  // potted plants flanking the plaza landmark doors
  for (const [x, z] of [[-12.3, -14.4], [-6.8, -14.4], [6.8, -14.4], [12.3, -14.4], [-3, 14.4], [3, 14.4]] as const) add('planter', x, z)
  add('bin', -6.2, 9.2)
  add('bin', 6.2, 9.2)

  // main street: lamps on the curbs (staggered), bins against the walls, bikes outside the sports shop, roadworks
  for (const z of [-21, -31, -41, -51]) add('lamp', -3.9, z, 0)
  for (const z of [-26, -46, -56]) add('lamp', 3.9, z, Math.PI)
  for (const z of [-24, -44]) add('bin', -5.6, z)
  add('bin', 5.6, -52)
  for (const z of [-39.2, -39.8, -40.4]) add('bike', 5.0, z, Math.PI)
  add('bollard', -3.75, -17)
  add('bollard', 3.75, -17)
  add('barrier', -4.75, -48.5, Q)
  add('barrier', -4.75, -50.6, Q)
  add('planter', 5.55, -29.5)

  // east alley: lamps, bikes and clutter along both walls, the middle stays free
  add('lamp', 24, 2.7, Q)
  add('lamp', 40, -2.7, -Q)
  add('bike', 34, -2.5)
  const alleySlots: [number, number][] = [[20, -2.5], [21, -2.5], [29, 2.45], [30, 2.45], [36.5, 2.45], [44, -2.45], [45, -2.45]]
  for (const [x, z] of alleySlots) add(rng.pick(['crate', 'crate', 'bin'] as const), x, z)

  // west street: lamps on alternating sidewalks, bins, bikes, bollards at the plaza mouth, roadworks
  for (const [x, z] of [[-22, 3.85], [-34, -3.85], [-46, 3.85]] as const) add('lamp', x, z, z > 0 ? Q : -Q)
  add('bin', -28, -4.6)
  add('bin', -40, 4.6)
  add('bike', -31, 4.35)
  add('bike', -32.9, 4.35)
  for (const z of [-4.25, 4.25]) add('bollard', -17, z)
  add('barrier', -43, -2.45)

  // court: a bench on each side, facing the play
  add('bench', -8.3, -72, Q)
  add('bench', 8.3, -72, -Q)
  // court lot: bollards framing the entrance, barriers and crates at the edges
  for (const x of [-8.5, -7.2, 7.2, 8.5]) add('bollard', x, -61)
  add('barrier', -12.5, -62.5)
  add('barrier', 12.5, -62.5)
  for (const [x, z] of [[-14.6, -80], [-14.6, -81], [14.6, -78], [14.6, -82.6]] as const) add(rng.pick(['crate', 'crate', 'bin'] as const), x, z)
  return out
}

export const props: readonly Prop[] = generateProps()

/** Collision footprints of all props (buildings add theirs in district.ts). */
export function propBlockers(): Rect[] {
  return props.map(propFootprint)
}

// ——— models ———

const METAL = '#2b2730'
const WOOD = '#b0603a'
const p = (tag: string, color: string, pos: Part['pos'], size: Part['size'], extra: Partial<Part> = {}): Part => ({
  tag, layer: 'solid', color, pos, size, ...extra,
})

const MODELS: Record<PropKind, () => Part[]> = {
  lamp: () => [
    p('base', METAL, [0, 0.2, 0], [0.3, 0.4, 0.3], { shape: 'cyl' }),
    p('pole', METAL, [0, 2.3, 0], [0.13, 4.2, 0.13], { shape: 'cyl' }),
    p('arm', METAL, [0.6, 4.4, 0], [1.3, 0.08, 0.08]),
    p('head', '#1d1a22', [1.2, 4.32, 0], [0.56, 0.16, 0.32]),
    p('light', '#ffe2a8', [1.2, 4.23, 0], [0.44, 0.03, 0.22], { layer: 'lit' }),
  ],
  bench: () => [
    ...[-0.85, 0.85].map((x) => p('leg', METAL, [x, 0.22, 0], [0.08, 0.44, 0.6])),
    p('seat', WOOD, [0, 0.47, 0.06], [2.0, 0.07, 0.46]),
    p('back', WOOD, [0, 0.76, -0.27], [2.0, 0.36, 0.07]),
    ...[-0.85, 0.85].map((x) => p('back-post', METAL, [x, 0.62, -0.29], [0.07, 0.4, 0.07])),
  ],
  bin: () => [
    p('body', '#3d4f45', [0, 0.45, 0], [0.5, 0.9, 0.5], { shape: 'cyl' }),
    p('band', colors.yellow, [0, 0.68, 0], [0.52, 0.08, 0.52], { shape: 'cyl' }),
    p('lid', '#2c3a33', [0, 0.94, 0], [0.56, 0.08, 0.56], { shape: 'cyl' }),
  ],
  bollard: () => [
    p('post', '#3a3540', [0, 0.42, 0], [0.22, 0.84, 0.22], { shape: 'cyl' }),
    p('stripe', colors.red, [0, 0.7, 0], [0.24, 0.1, 0.24], { shape: 'cyl' }),
    p('cap', colors.cream, [0, 0.86, 0], [0.26, 0.06, 0.26], { shape: 'cyl' }),
  ],
  barrier: () => [
    ...[-0.85, 0.85].flatMap((x) => [
      p('foot', METAL, [x, 0.05, 0], [0.28, 0.1, 0.4]),
      p('post', METAL, [x, 0.5, 0], [0.07, 0.9, 0.07]),
    ]),
    ...[0.55, 0.85].flatMap((y, row) => [0, 1, 2, 3, 4].map((i) =>
      p('panel', (i + row) % 2 ? colors.cream : colors.red, [-0.76 + i * 0.38, y, 0], [0.38, 0.2, 0.05]))),
  ],
  bike: () => {
    const frame = colors.cyan
    const wheel = (x: number): Part[] => [
      p('tyre', '#18161c', [x, 0.33, 0], [0.66, 0.05, 0.66], { shape: 'cyl', rot: [Q, 0, 0] }),
      p('hub', '#8a8590', [x, 0.33, 0], [0.12, 0.08, 0.12], { shape: 'cyl', rot: [Q, 0, 0] }),
    ]
    return [
      ...wheel(-0.5), ...wheel(0.5),
      p('top-tube', frame, [0.02, 0.72, 0], [0.75, 0.05, 0.05]),
      p('down-tube', frame, [0.08, 0.52, 0], [0.86, 0.05, 0.05], { rot: [0, 0, -0.62] }),
      p('seat-tube', frame, [-0.27, 0.55, 0], [0.05, 0.5, 0.05], { rot: [0, 0, -0.25] }),
      p('stays', frame, [-0.4, 0.38, 0], [0.32, 0.04, 0.12]),
      p('fork', frame, [0.45, 0.55, 0], [0.05, 0.5, 0.06], { rot: [0, 0, 0.2] }),
      p('saddle', '#1d1a22', [-0.33, 0.86, 0], [0.24, 0.05, 0.1]),
      p('bars', '#1d1a22', [0.4, 0.88, 0], [0.05, 0.05, 0.46]),
    ]
  },
  crate: () => [
    p('box', '#a8784a', [0, 0.37, 0], [0.74, 0.74, 0.74]),
    p('tape', '#d9c08f', [0, 0.745, 0], [0.12, 0.01, 0.76]),
    p('box', '#bf8a57', [0.04, 1.03, -0.02], [0.56, 0.58, 0.5], { rot: [0, 0.35, 0] }),
  ],
  planter: () => [
    p('pot', '#b5583c', [0, 0.25, 0], [0.6, 0.5, 0.6], { shape: 'cyl' }),
    p('rim', '#8f4430', [0, 0.5, 0], [0.66, 0.06, 0.66], { shape: 'cyl' }),
    p('bush', '#4f8a52', [0, 0.78, 0], [0.66, 0.6, 0.66], { shape: 'ball' }),
  ],
  tree: () => [
    p('planter', '#5a4c56', [0, 0.25, 0], [1.4, 0.5, 1.4]),
    p('soil', '#3a2c2a', [0, 0.505, 0], [1.2, 0.01, 1.2]),
    p('trunk', '#5b3a2c', [0, 1.75, 0], [0.24, 2.5, 0.24], { shape: 'cyl' }),
    p('leaves', '#3f7a4f', [0, 3.4, 0], [2.6, 1.8, 2.6], { shape: 'ball' }),
    p('leaves', '#5c9a5a', [0.35, 4.05, 0.2], [1.7, 1.3, 1.7], { shape: 'ball' }),
    p('leaves', '#4a8a55', [-0.5, 3.75, -0.35], [1.4, 1.1, 1.4], { shape: 'ball' }),
  ],
}

export function propParts(kind: PropKind): Part[] {
  return MODELS[kind]()
}

// ——— overhead cables ———

export interface Cable {
  a: [number, number, number]
  b: [number, number, number]
  /** Drop at mid-span, metres. */
  sag: number
  /** Paper lanterns hung along the cable. */
  lanterns?: boolean
}

export const cables: readonly Cable[] = [
  // across the main street (lanterns lead the eye towards the court)
  ...[-22, -37, -52].map((z, i): Cable => ({ a: [-6, 7.4 - i * 0.3, z], b: [6, 7.8 - i * 0.2, z + 1.5], sag: 0.9, lanterns: true })),
  // across the alley
  ...[20, 31, 43].map((x, i): Cable => ({ a: [x, 6.6 + i * 0.3, -3], b: [x + 1.2, 7, 3], sag: 0.5 })),
  // across the west street
  ...[-24, -38].map((x): Cable => ({ a: [x, 6.4, -5], b: [x - 1, 6.9, 5], sag: 0.6 })),
  // diagonal across the plaza mouth of the main street
  { a: [-6, 8.4, -15.2], b: [6, 8.2, -20], sag: 1.0 },
]

/** A cable as thin straight segments along a parabola, plus its lanterns. */
export function cableParts(c: Cable, segments = 10): Part[] {
  const at = (t: number): [number, number, number] => [
    c.a[0] + (c.b[0] - c.a[0]) * t,
    c.a[1] + (c.b[1] - c.a[1]) * t - 4 * c.sag * t * (1 - t),
    c.a[2] + (c.b[2] - c.a[2]) * t,
  ]
  const out: Part[] = []
  for (let i = 0; i < segments; i++) {
    const p0 = at(i / segments)
    const p1 = at((i + 1) / segments)
    const dx = p1[0] - p0[0]
    const dy = p1[1] - p0[1]
    const dz = p1[2] - p0[2]
    const flat = Math.hypot(dx, dz)
    out.push({
      tag: 'cable', layer: 'solid', color: '#141218',
      pos: [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2, (p0[2] + p1[2]) / 2],
      size: [Math.hypot(flat, dy), 0.035, 0.035],
      // Euler XYZ applies z (pitch) first, then y (heading)
      rot: [0, Math.atan2(-dz, dx), Math.atan2(dy, flat)],
    })
  }
  if (c.lanterns) {
    const tones = [colors.red, colors.yellow, '#ff8a3d']
    for (let i = 1; i < 6; i++) {
      const [x, y, z] = at(i / 6)
      out.push({ tag: 'lantern', layer: 'lit', color: tones[i % tones.length]!, shape: 'cyl', pos: [x, y - 0.28, z], size: [0.3, 0.4, 0.3] })
    }
  }
  return out
}
