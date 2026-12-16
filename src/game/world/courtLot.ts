import { colors } from '../../design/tokens'
import type { Part } from './buildingKit'
import { rect, type Rect } from './rect'

/**
 * Court lot dressing for Phase 3: the fenced area where Phase 4 builds the half-court, floodlight
 * masts and an entrance arch with the court's sign (221 COURT or STREETBALL), all visible from the main street.
 */

/** Fenced court area; the opening faces the main street (south side, +z). */
export const COURT_AREA = rect(-9, -82, 9, -65)
const OPENING = 3 // half-width of the gap in the south fence
const FENCE_T = 0.12
const FENCE_H = 3
export const MASTS: readonly [number, number][] = [[-10, -64.2], [10, -64.2], [-10, -82.8], [10, -82.8]]
const MAST_W = 0.5
const GATE_X = 5.5
const GATE_Z = -61
const POST_W = 0.4
const ARCH_TOP = 6.4

/** Ground light pool of each floodlight, 4 m in from its mast towards the court centre. */
export const FLOOD_POOLS: readonly { x: number; z: number; size: number }[] = MASTS.map(([x, z]) => {
  const cx = (COURT_AREA.x0 + COURT_AREA.x1) / 2
  const cz = (COURT_AREA.z0 + COURT_AREA.z1) / 2
  const d = Math.hypot(cx - x, cz - z)
  return { x: x + ((cx - x) / d) * 4, z: z + ((cz - z) / d) * 4, size: 11 }
})

/** The two names proposed for the court (Phase 6): Gatta picks one. */
export const COURT_NAMES = { court221: '221 COURT', streetball: 'STREETBALL' } as const

export type CourtName = keyof typeof COURT_NAMES
/** Default name; `?court=streetball` or `?court=court221` overrides it (to compare both). */
export const COURT_NAME: CourtName = 'court221'

function courtName(): string {
  const q = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('court')
  return COURT_NAMES[q && q in COURT_NAMES ? (q as CourtName) : COURT_NAME]
}

export const COURT_SIGN = {
  text: courtName(),
  sub: 'TERRAIN · 5 SHOTS CHALLENGE',
  pos: [0, 5.45, GATE_Z + 0.24] as [number, number, number],
  // the same height as the section signs: those stay the most legible text in the city
  size: [6.5, 0.72] as [number, number],
  rotY: 0,
}

function fenceRuns(): Rect[] {
  const a = COURT_AREA
  const t = FENCE_T / 2
  return [
    rect(a.x0 - t, a.z0 - t, a.x0 + t, a.z1 + t), // west (covers the corner posts)
    rect(a.x1 - t, a.z0 - t, a.x1 + t, a.z1 + t), // east
    rect(a.x0, a.z0 - t, a.x1, a.z0 + t), // north
    rect(a.x0, a.z1 - t, -OPENING, a.z1 + t), // south, left of the opening
    rect(OPENING, a.z1 - t, a.x1, a.z1 + t), // south, right of the opening
  ]
}

const square = (x: number, z: number, w: number) => rect(x - w / 2, z - w / 2, x + w / 2, z + w / 2)

/** Collision footprints: fence runs, floodlight masts, arch posts. */
export function courtLotBlockers(): Rect[] {
  return [
    ...fenceRuns(),
    ...MASTS.map(([x, z]) => square(x, z, MAST_W)),
    ...[-GATE_X, GATE_X].map((x) => square(x, GATE_Z, POST_W)),
  ]
}

const FENCE_METAL = '#55505e'
const WIRE = '#3b3742'

export function courtLotParts(): Part[] {
  const out: Part[] = []
  const box = (tag: string, color: string, pos: Part['pos'], size: Part['size'], extra: Partial<Part> = {}) =>
    out.push({ tag, layer: 'solid', color, pos, size, ...extra })

  // chain-link fence: posts, three rails and thin vertical wires
  for (const r of fenceRuns()) {
    const alongX = r.x1 - r.x0 > r.z1 - r.z0
    const [u0, u1] = alongX ? [r.x0, r.x1] : [r.z0, r.z1]
    const c = alongX ? (r.z0 + r.z1) / 2 : (r.x0 + r.x1) / 2
    const len = u1 - u0
    const at = (u: number, y: number): Part['pos'] => (alongX ? [u, y, c] : [c, y, u])
    const sz = (l: number, h: number, t: number): Part['size'] => (alongX ? [l, h, t] : [t, h, l])
    for (const y of [0.15, 1.5, FENCE_H - 0.05]) box('fence-rail', FENCE_METAL, at((u0 + u1) / 2, y), sz(len, 0.06, 0.06))
    const posts = Math.max(1, Math.round(len / 2.5))
    for (let i = 0; i <= posts; i++) box('fence-post', FENCE_METAL, at(u0 + 0.05 + ((len - 0.1) * i) / posts, FENCE_H / 2), sz(0.1, FENCE_H, 0.1))
    for (let u = u0 + 0.25; u < u1 - 0.1; u += 0.35) box('fence-wire', WIRE, at(u, FENCE_H / 2), sz(0.015, FENCE_H - 0.1, 0.015))
  }

  // floodlight masts, heads tilted towards the court centre
  for (const [x, z] of MASTS) {
    box('mast-base', '#3a3540', [x, 0.3, z], [MAST_W, 0.6, MAST_W])
    box('mast', FENCE_METAL, [x, 5.6, z], [0.26, 11.2, 0.26], { shape: 'cyl' })
    const yaw = Math.atan2(-(z - (COURT_AREA.z0 + COURT_AREA.z1) / 2), -x) // face the court
    box('flood-frame', '#1d1a22', [x, 11.2, z], [0.4, 1.0, 1.8], { rot: [0, yaw, 0] })
    for (const dy of [-0.22, 0.22]) {
      out.push({
        tag: 'flood-lamp', layer: 'lit', color: '#fff4d6',
        pos: [x + Math.cos(yaw) * 0.22, 11.2 + dy, z - Math.sin(yaw) * 0.22], size: [0.06, 0.34, 1.6], rot: [0, yaw, 0],
      })
    }
  }

  // entrance arch with the court colours
  for (const x of [-GATE_X, GATE_X]) {
    box('arch-post', '#26222c', [x, ARCH_TOP / 2, GATE_Z], [POST_W, ARCH_TOP, POST_W])
    box('arch-band', colors.red, [x, 2.9, GATE_Z], [POST_W + 0.02, 0.3, POST_W + 0.02])
    box('arch-band', colors.yellow, [x, 3.3, GATE_Z], [POST_W + 0.02, 0.12, POST_W + 0.02])
  }
  box('arch-beam', '#26222c', [0, ARCH_TOP + 0.2, GATE_Z], [GATE_X * 2 + POST_W, 0.4, POST_W])
  box('arch-trim', colors.red, [0, ARCH_TOP - 0.03, GATE_Z + 0.05], [GATE_X * 2 + POST_W, 0.06, POST_W])
  out.push({ tag: 'sign-back', layer: 'solid', color: '#141218', pos: [0, COURT_SIGN.pos[1], GATE_Z + 0.12], size: [COURT_SIGN.size[0] + 0.3, COURT_SIGN.size[1] + 0.2, 0.18] })
  for (const x of [-2.6, 2.6]) box('sign-hanger', FENCE_METAL, [x, 6.25, GATE_Z + 0.1], [0.05, 0.3, 0.05])
  return out
}
