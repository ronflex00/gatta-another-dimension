import { colors } from '../../design/tokens'
import type { Part } from './buildingKit'
import { MASTS } from './courtLot'
import { rect, type Rect } from './rect'

/**
 * GATTA STREETBALL half-court (Phase 4), with FIBA dimensions in metres: 15 m wide, 14 m deep
 * half-court; rim 3.05 m up, 0.45 m across, its centre 1.575 m in front of the baseline;
 * backboard 1.8 × 1.05 m, 1.2 m in; key 4.9 m wide, free-throw line 5.8 m from the baseline;
 * 3-point arc 6.75 m from the rim with straight corners 0.9 m in from the sidelines.
 * The hoop faces the gate (south), so a player walking in from the main street faces the basket.
 */

export const COURT = { x0: -7.5, x1: 7.5, baseline: -80, mid: -66 }
export const HOOP = {
  x: 0,
  z: COURT.baseline + 1.575,
  rimY: 3.05,
  rimR: 0.225,
  board: { z: COURT.baseline + 1.2, w: 1.8, h: 1.05, bottom: 2.9 },
  pole: { z: COURT.baseline - 1.1 },
}
export const KEY = { w: 4.9, ftZ: COURT.baseline + 5.8 }
export const THREE_PT = { r: 6.75, cornerX: COURT.x1 - 0.9 }
const FT_R = 1.8
const RESTRICTED_R = 1.25

/** The ball (Ø 0.24 m, as asked) waits on a small rack at the top of the arc. */
export const BALL_RACK = { x: 0, z: -70.6, top: 0.75 }
export const BALL = { r: 0.12, rest: [BALL_RACK.x, BALL_RACK.top + 0.12, BALL_RACK.z] as [number, number, number] }
/** E point: on the gate side of the rack, so the player faces the hoop. */
export const BALL_ZONE = { x: BALL_RACK.x, z: BALL_RACK.z + 1.2 }

// ——— lines ———

export interface Line {
  kind: 'boundary' | 'key' | 'ft-circle' | 'three-corner' | 'three-arc' | 'restricted' | 'center'
  x0: number
  z0: number
  x1: number
  z1: number
}

/** Arc around (cx, cz): angle 0 points to +z (towards the gate), positive towards +x. */
function arc(kind: Line['kind'], cx: number, cz: number, r: number, a0: number, a1: number, n: number, dashed = false): Line[] {
  const out: Line[] = []
  for (let i = 0; i < n; i++) {
    if (dashed && i % 2) continue
    const s = a0 + ((a1 - a0) * i) / n
    const e = a0 + ((a1 - a0) * (i + 1)) / n
    out.push({ kind, x0: cx + r * Math.sin(s), z0: cz + r * Math.cos(s), x1: cx + r * Math.sin(e), z1: cz + r * Math.cos(e) })
  }
  return out
}

export function courtLines(): Line[] {
  const { x0, x1, baseline, mid } = COURT
  const k = KEY.w / 2
  const a3 = Math.asin(THREE_PT.cornerX / THREE_PT.r)
  const join = HOOP.z + THREE_PT.r * Math.cos(a3)
  return [
    { kind: 'boundary', x0, z0: baseline, x1, z1: baseline },
    { kind: 'boundary', x0, z0: baseline, x1: x0, z1: mid },
    { kind: 'boundary', x0: x1, z0: baseline, x1, z1: mid },
    { kind: 'boundary', x0, z0: mid, x1, z1: mid },
    { kind: 'key', x0: -k, z0: baseline, x1: -k, z1: KEY.ftZ },
    { kind: 'key', x0: k, z0: baseline, x1: k, z1: KEY.ftZ },
    { kind: 'key', x0: -k, z0: KEY.ftZ, x1: k, z1: KEY.ftZ },
    // free-throw circle: solid outside the key, dashed inside
    ...arc('ft-circle', 0, KEY.ftZ, FT_R, -Math.PI / 2, Math.PI / 2, 20),
    ...arc('ft-circle', 0, KEY.ftZ, FT_R, Math.PI / 2, (3 * Math.PI) / 2, 16, true),
    { kind: 'three-corner', x0: -THREE_PT.cornerX, z0: baseline, x1: -THREE_PT.cornerX, z1: join },
    { kind: 'three-corner', x0: THREE_PT.cornerX, z0: baseline, x1: THREE_PT.cornerX, z1: join },
    ...arc('three-arc', HOOP.x, HOOP.z, THREE_PT.r, -a3, a3, 48),
    ...arc('restricted', HOOP.x, HOOP.z, RESTRICTED_R, -Math.PI / 2, Math.PI / 2, 16),
    // half of the centre circle, on this side of the midcourt line
    ...arc('center', 0, mid, FT_R, Math.PI / 2, (3 * Math.PI) / 2, 20),
  ]
}

const LINE_W = 0.05
export const FLOOR_TOP = 0.026
const PAINT_TOP = 0.03
const LINE_TOP = 0.036
const slab = (tag: string, color: string, r: Rect, top: number, thick = 0.02): Part => ({
  tag, layer: 'solid', color,
  pos: [(r.x0 + r.x1) / 2, top - thick / 2, (r.z0 + r.z1) / 2],
  size: [r.x1 - r.x0, thick, r.z1 - r.z0],
})

/** Floor, apron, painted key and the lines as thin flat boxes (merged into the city, no draw call). */
export function courtSurfaceParts(): Part[] {
  const { x0, x1, baseline, mid } = COURT
  const out: Part[] = [
    slab('court-apron', '#231f3f', rect(x0 - 0.6, baseline - 0.6, x1 + 0.6, mid + 0.6), FLOOR_TOP - 0.004),
    slab('court-floor', '#2f3a7a', rect(x0, baseline, x1, mid), FLOOR_TOP),
    slab('court-paint', '#c8343a', rect(-KEY.w / 2, baseline, KEY.w / 2, KEY.ftZ), PAINT_TOP),
  ]
  for (const l of courtLines()) {
    const dx = l.x1 - l.x0
    const dz = l.z1 - l.z0
    const len = Math.hypot(dx, dz) + LINE_W // overlap at the joints
    out.push({
      tag: 'court-line', layer: 'solid', color: colors.cream,
      pos: [(l.x0 + l.x1) / 2, LINE_TOP - 0.003, (l.z0 + l.z1) / 2],
      size: [len, 0.006, LINE_W], rot: [0, Math.atan2(-dz, dx), 0],
    })
  }
  return out
}

// ——— hoop (the rim and net are drawn by Court.tsx) ———

const POLE = '#26222c'

export function hoopParts(): Part[] {
  const pz = HOOP.pole.z
  const b = HOOP.board
  const p = (tag: string, color: string, pos: Part['pos'], size: Part['size'], extra: Partial<Part> = {}): Part =>
    ({ tag, layer: 'solid', color, pos, size, ...extra })
  const armY = 3.75
  const armZ0 = pz
  const armZ1 = b.z - 0.03
  const braceFrom = [2.95, pz + 0.1] as const
  const braceTo = [armY - 0.06, pz + 1.5] as const
  const bdz = braceTo[1] - braceFrom[1]
  const bdy = braceTo[0] - braceFrom[0]
  const front = b.z + 0.03
  const boxY = HOOP.rimY + 0.225
  return [
    p('hoop-base', '#3a3540', [0, 0.05, pz], [0.8, 0.1, 0.8]),
    p('hoop-pole', POLE, [0, 1.95, pz], [0.2, 3.9, 0.2]),
    p('hoop-pad', colors.red, [0, 1.0, pz], [0.3, 1.8, 0.3]),
    p('hoop-arm', POLE, [0, armY, (armZ0 + armZ1) / 2], [0.12, 0.12, armZ1 - armZ0]),
    p('hoop-brace', POLE, [0, (braceFrom[0] + braceTo[0]) / 2, (braceFrom[1] + braceTo[1]) / 2], [0.08, 0.08, Math.hypot(bdz, bdy)],
      { rot: [-Math.atan2(bdy, bdz), 0, 0] }),
    p('backboard', '#f2ece0', [0, b.bottom + b.h / 2, b.z], [b.w, b.h, 0.05]),
    // frame and the shooter's square (0.59 × 0.45, bottom edge level with the rim)
    ...[b.bottom + b.h - 0.02, b.bottom + 0.02].map((y) => p('board-frame', colors.ink, [0, y, front], [b.w, 0.04, 0.01])),
    ...[-1, 1].map((s) => p('board-frame', colors.ink, [s * (b.w / 2 - 0.02), b.bottom + b.h / 2, front], [0.04, b.h, 0.01])),
    p('board-square', colors.red, [0, HOOP.rimY + 0.45 - 0.025, front], [0.59, 0.05, 0.01]),
    p('board-square', colors.red, [0, HOOP.rimY + 0.025, front], [0.59, 0.05, 0.01]),
    ...[-1, 1].map((s) => p('board-square', colors.red, [s * (0.295 - 0.025), boxY, front], [0.05, 0.45, 0.01])),
    p('rim-bracket', '#ff6a2a', [0, HOOP.rimY - 0.03, b.z + 0.09], [0.18, 0.06, 0.15]),
  ]
}

/** The ball rack: base, post and cup. */
export function rackParts(): Part[] {
  const { x, z, top } = BALL_RACK
  return [
    { tag: 'rack-base', layer: 'solid', color: '#3a3540', pos: [x, 0.03, z], size: [0.46, 0.06, 0.46] },
    { tag: 'rack-post', layer: 'solid', color: colors.yellow, pos: [x, (top - 0.03) / 2 + 0.03, z], size: [0.07, top - 0.06, 0.07], shape: 'cyl' },
    { tag: 'rack-cup', layer: 'solid', color: colors.ink, pos: [x, top - 0.02, z], size: [0.2, 0.04, 0.2], shape: 'cyl' },
  ]
}

export function courtParts(): Part[] {
  return [...courtSurfaceParts(), ...hoopParts(), ...rackParts()]
}

const square = (x: number, z: number, w: number) => rect(x - w / 2, z - w / 2, x + w / 2, z + w / 2)

/** The hoop's base and the ball rack collide; the floor and the lines do not. */
export function courtBlockers(): Rect[] {
  return [square(0, HOOP.pole.z, 0.8), square(BALL_RACK.x, BALL_RACK.z, 0.46)]
}

// ——— floodlights: real spot lights from the mast heads ———

export const FLOODLIGHTS = MASTS.map(([x, z]) => ({
  pos: [x, 11.2, z] as [number, number, number],
  target: [(COURT.x0 + COURT.x1) / 2, 0, (COURT.baseline + COURT.mid) / 2 + (z > -70 ? -1.5 : 1.5)] as [number, number, number],
  intensity: 420,
}))

// ——— ball seams and net sway ———

/** cos(55°): the curved seams are small circles around ±x crossing the equator. */
const CURVE = Math.cos((55 * Math.PI) / 180)

/** Distance (unit sphere) from a point on the ball to its nearest black seam. */
export function ballSeamDistance([x, y]: readonly [number, number, number]): number {
  return Math.min(Math.abs(y), Math.abs(x), Math.abs(Math.abs(x) - CURVE))
}

/** Sideways sway of the net at depth d (0 = rim, 1 = bottom) and time t. */
export function netSway(d: number, t: number, amp: number): number {
  return amp * d * (0.7 * Math.sin(2.1 * t + d * 2) + 0.3 * Math.sin(3.7 * t + 1))
}

/** GLSL twin of netSway. */
export const NET_SWAY_GLSL = /* glsl */ `
float netSway(float d, float t, float amp) {
  return amp * d * (0.7 * sin(2.1 * t + d * 2.0) + 0.3 * sin(3.7 * t + 1.0));
}
`

/** Envelope (0..1) of the net's reaction `age` seconds after a ball went through it. */
export function netKick(age: number): number {
  if (!(age >= 0) || !Number.isFinite(age)) return 0
  return Math.min(1, age / 0.04) * Math.exp(-age * 3.2)
}
