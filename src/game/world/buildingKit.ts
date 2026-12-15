import { colors } from '../../design/tokens'
import type { Building, Facing, Walkable } from './district'
import { createRng, type Rng } from './rng'

/**
 * Modular building kit: turns a footprint into coloured boxes (body, cornices, windows, balconies,
 * fire escapes, AC units, shutters, shopfronts). Pure data, merged into a few meshes by mergeParts.
 */

/** Render layers: `solid` is lit toon geometry, the others glow (windows, neon tubes). */
export type Layer = 'solid' | 'lit' | 'neon-red' | 'neon-yellow' | 'neon-cyan' | 'puddle'

export interface Part {
  tag: string
  layer: Layer
  color: string
  shape?: 'box' | 'cyl' | 'ball'
  pos: [number, number, number]
  size: [number, number, number]
  rot?: [number, number, number]
}

export interface Span {
  side: Facing
  from: number
  to: number
}

/** Below this height nothing may protrude from a facade (it would snag the player with no collider). */
export const FLOOR_CLEAR_HEIGHT = 2.4
export const GROUND_FLOOR = 4
export const FLOOR = 3.2
const EPS = 1e-6

/** Facade stretches of a building that face a walkable area (only those get detail). */
export function publicSpans(b: Building, walkables: readonly Walkable[]): Span[] {
  const r = b.rect
  const out: Span[] = []
  for (const w of walkables) {
    const q = w.rect
    const ox = [Math.max(r.x0, q.x0), Math.min(r.x1, q.x1)] as const
    const oz = [Math.max(r.z0, q.z0), Math.min(r.z1, q.z1)] as const
    if (Math.abs(q.z0 - r.z1) < EPS && ox[1] - ox[0] > EPS) out.push({ side: 'S', from: ox[0], to: ox[1] })
    if (Math.abs(q.z1 - r.z0) < EPS && ox[1] - ox[0] > EPS) out.push({ side: 'N', from: ox[0], to: ox[1] })
    if (Math.abs(q.x0 - r.x1) < EPS && oz[1] - oz[0] > EPS) out.push({ side: 'E', from: oz[0], to: oz[1] })
    if (Math.abs(q.x1 - r.x0) < EPS && oz[1] - oz[0] > EPS) out.push({ side: 'W', from: oz[0], to: oz[1] })
  }
  return out
}

const WALLS = ['#8a4b3c', '#a8724c', '#c9b79c', '#5e6b73', '#7d5a78', '#46506a', '#a35d4a', '#d6c3a5', '#6f7d5c']
const TRIMS = ['#efe2cf', '#2a2430', '#c8b49a', '#3b3445']
const SHUTTERS = ['#3f6f6a', '#9c3b35', '#c9a23f', '#2f4f7a']
const AWNINGS = [colors.red, colors.yellow, colors.cyan, '#2a2430']
const GLASS = ['#1b2333', '#222b3d', '#2b2a3f']
const LIT = ['#ffd38a', '#ffc46b', '#ffe3a8', '#f9b56a']
const METAL = '#2c2a33'
const SECTION_ACCENT: Record<string, string> = {
  about: colors.red, projects: colors.yellow, experience: colors.cyan, skills: colors.red,
  education: colors.yellow, journey: colors.cyan, hobbies: colors.red, contact: colors.yellow,
}

/** Places a box on a facade: u along the facade, y up, `out` metres in front of it. */
export function placer(b: Building, side: Facing) {
  const r = b.rect
  const plane = side === 'S' ? r.z1 : side === 'N' ? r.z0 : side === 'E' ? r.x1 : r.x0
  const n = side === 'S' || side === 'E' ? 1 : -1
  const alongX = side === 'S' || side === 'N'
  return (u: number, y: number, out: number, w: number, h: number, d: number): Pick<Part, 'pos' | 'size'> => alongX
    ? { pos: [u, y, plane + n * out], size: [w, h, d] }
    : { pos: [plane + n * out, y, u], size: [d, h, w] }
}

interface Style {
  wall: string
  trim: string
  shutter: string
  awning: string
  litChance: number
  balconies: number
  shutters: boolean
  acChance: number
  fireEscape: boolean
}

function styleFor(b: Building, rng: Rng): Style {
  return {
    wall: rng.pick(WALLS),
    trim: rng.pick(TRIMS),
    shutter: rng.pick(SHUTTERS),
    awning: b.section ? SECTION_ACCENT[b.section] ?? colors.red : rng.pick(AWNINGS),
    litChance: rng.range(0.2, 0.45),
    balconies: rng.chance(0.55) ? rng.range(0.15, 0.35) : 0,
    shutters: rng.chance(0.5),
    acChance: rng.range(0.08, 0.22),
    fireEscape: rng.chance(0.5),
  }
}

/** Shopfront centred on the door, kept inside the facade with room for the pilasters. */
export const shopfrontWidth = (du: number, span: Span) => Math.min(8, 2 * Math.min(du - span.from, span.to - du) - 1.4)

/** Facade coordinate of a point along a span's side. */
export const alongSpan = (side: Facing, x: number, z: number) => (side === 'S' || side === 'N' ? x : z)

export function buildingParts(b: Building, spans: readonly Span[]): Part[] {
  const rng = createRng(b.seed * 7919)
  const s = styleFor(b, rng)
  const parts: Part[] = []
  const r = b.rect
  const add = (tag: string, layer: Layer, color: string, p: Pick<Part, 'pos' | 'size'>, extra: Partial<Part> = {}) =>
    parts.push({ tag, layer, color, ...p, ...extra })

  // body + parapet
  const cx = (r.x0 + r.x1) / 2
  const cz = (r.z0 + r.z1) / 2
  const w = r.x1 - r.x0
  const d = r.z1 - r.z0
  add('body', 'solid', s.wall, { pos: [cx, b.height / 2, cz], size: [w, b.height, d] })
  const top = b.height + 0.3
  add('parapet', 'solid', s.trim, { pos: [cx, top, r.z0 + 0.12], size: [w, 0.6, 0.24] })
  add('parapet', 'solid', s.trim, { pos: [cx, top, r.z1 - 0.12], size: [w, 0.6, 0.24] })
  add('parapet', 'solid', s.trim, { pos: [r.x0 + 0.12, top, cz], size: [0.24, 0.6, d - 0.48] })
  add('parapet', 'solid', s.trim, { pos: [r.x1 - 0.12, top, cz], size: [0.24, 0.6, d - 0.48] })
  // roof clutter: water tank, AC boxes, vents
  if (rng.chance(0.5)) {
    const tx = rng.range(r.x0 + 2, r.x1 - 2)
    const tz = rng.range(r.z0 + 2, r.z1 - 2)
    add('roof-tank', 'solid', '#4a3b33', { pos: [tx, b.height + 1.6, tz], size: [1.6, 1.8, 1.6] }, { shape: 'cyl' })
    for (const [ox, oz] of [[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]] as const) {
      add('roof-tank', 'solid', METAL, { pos: [tx + ox, b.height + 0.35, tz + oz], size: [0.1, 0.7, 0.1] })
    }
  }
  for (let i = rng.int(1, 3); i > 0; i--) {
    add('roof-ac', 'solid', '#8d8f96', {
      pos: [rng.range(r.x0 + 1.5, r.x1 - 1.5), b.height + 0.45, rng.range(r.z0 + 1.5, r.z1 - 1.5)], size: [1.2, 0.9, 0.9],
    })
  }

  const floors = Math.max(1, Math.floor((b.height - GROUND_FLOOR - 0.8) / FLOOR))
  const bladeSpan = [...spans].filter((sp) => sp.side !== b.mural && sp.to - sp.from >= 6)
    .sort((a, c) => (c.to - c.from) - (a.to - a.from))[0]
  for (const span of spans) {
    const at = placer(b, span.side)
    const len = span.to - span.from
    const mid = (span.from + span.to) / 2
    add('cornice', 'solid', s.trim, at(mid, b.height - 0.3, 0.25, len, 0.5, 0.5))
    add('cornice', 'solid', s.trim, at(mid, b.height - 0.7, 0.12, len, 0.14, 0.24))
    // a mural wall stays bare below the cornice (streetArt.ts paints it)
    if (b.mural === span.side) continue
    add('string-course', 'solid', s.trim, at(mid, GROUND_FLOOR, 0.12, len, 0.2, 0.24))
    for (let f = 1; f < floors; f++) add('string-course', 'solid', s.trim, at(mid, GROUND_FLOOR + f * FLOOR, 0.05, len, 0.1, 0.1))

    // upper floors: windows, sills, shutters, balconies, AC units
    const cols = Math.max(1, Math.floor((len - 1.2) / 2.6))
    const pitch = len / cols
    const escapeCol = s.fireEscape && cols >= 3 && (span.side === 'E' || span.side === 'W' || len > 14) ? rng.int(0, cols - 2) : -1
    for (let c = 0; c < cols; c++) {
      const u = span.from + pitch * (c + 0.5)
      const onEscape = c === escapeCol || c === escapeCol + 1
      for (let f = 0; f < floors; f++) {
        const y = GROUND_FLOOR + f * FLOOR + 1.55
        const lit = rng.chance(s.litChance)
        add('window', lit ? 'lit' : 'solid', lit ? rng.pick(LIT) : rng.pick(GLASS), at(u, y, 0.03, 1.1, 1.6, 0.1))
        add('window-frame', 'solid', s.trim, at(u, y + 0.88, 0.06, 1.3, 0.14, 0.14))
        add('sill', 'solid', s.trim, at(u, y - 0.86, 0.1, 1.35, 0.1, 0.22))
        if (s.shutters && !onEscape && rng.chance(0.7)) {
          add('shutter', 'solid', s.shutter, at(u - 0.85, y, 0.06, 0.55, 1.6, 0.06))
          add('shutter', 'solid', s.shutter, at(u + 0.85, y, 0.06, 0.55, 1.6, 0.06))
        }
        if (onEscape) continue
        if (s.balconies && f < floors - 1 && rng.chance(s.balconies)) {
          const yb = GROUND_FLOOR + f * FLOOR + 0.06
          add('balcony', 'solid', s.trim, at(u, yb, 0.45, 1.9, 0.12, 0.9))
          add('balcony', 'solid', METAL, at(u, yb + 0.5, 0.88, 1.9, 0.06, 0.05))
          for (const k of [-0.9, -0.45, 0, 0.45, 0.9]) add('balcony', 'solid', METAL, at(u + k, yb + 0.28, 0.88, 0.04, 0.5, 0.04))
          add('balcony', 'solid', METAL, at(u - 0.93, yb + 0.5, 0.45, 0.05, 0.06, 0.9))
          add('balcony', 'solid', METAL, at(u + 0.93, yb + 0.5, 0.45, 0.05, 0.06, 0.9))
          if (rng.chance(0.5)) add('balcony-plant', 'solid', '#3d6b3f', at(u + 0.55, yb + 0.35, 0.6, 0.35, 0.45, 0.35))
        } else if (rng.chance(s.acChance)) {
          add('ac', 'solid', '#b9bcc2', at(u + 0.2, y - 1.25, 0.3, 0.75, 0.5, 0.5))
          add('ac', 'solid', '#5c5f66', at(u + 0.2, y - 1.25, 0.56, 0.55, 0.36, 0.03))
        }
      }
    }

    // one projecting blade sign per building, between two window columns, clear of the fire escape
    if (span === bladeSpan && cols >= 2) {
      const free = Array.from({ length: cols - 1 }, (_, i) => i + 1).filter((c) => escapeCol < 0 || c < escapeCol || c > escapeCol + 2)
      if (free.length) {
        const u = span.from + pitch * rng.pick(free)
        add('blade-bracket', 'solid', METAL, at(u, 6.55, 0.55, 0.06, 0.06, 1.0))
        add('blade-bracket', 'solid', METAL, at(u, 4.25, 0.55, 0.06, 0.06, 1.0))
      }
    }

    // fire escape: a platform per floor, zig-zag stairs, drop ladder stopping above head height
    if (escapeCol >= 0) {
      const u0 = span.from + pitch * (escapeCol + 1)
      const sideways = span.side === 'S' || span.side === 'N'
      for (let f = 0; f < floors; f++) {
        const y = GROUND_FLOOR + f * FLOOR
        add('fire-escape', 'solid', METAL, at(u0, y, 0.6, pitch * 1.6, 0.08, 1.1))
        add('fire-escape', 'solid', METAL, at(u0, y + 0.9, 1.12, pitch * 1.6, 0.05, 0.05))
        add('fire-escape', 'solid', METAL, at(u0 - pitch * 0.8, y + 0.45, 1.12, 0.05, 0.9, 0.05))
        add('fire-escape', 'solid', METAL, at(u0 + pitch * 0.8, y + 0.45, 1.12, 0.05, 0.9, 0.05))
        if (f < floors - 1) {
          const run = pitch * 1.2
          const ang = Math.atan2(FLOOR, run) * (f % 2 ? 1 : -1)
          const len3 = Math.hypot(run, FLOOR)
          const p = at(u0, y + FLOOR / 2, 0.6, len3, 0.06, 0.6)
          add('fire-escape', 'solid', METAL, p, { rot: sideways ? [0, 0, ang] : [ang, 0, 0] })
        }
      }
      add('fire-escape', 'solid', METAL, at(u0 + pitch * 0.6, (FLOOR_CLEAR_HEIGHT + 0.1 + GROUND_FLOOR) / 2, 0.95, 0.4, GROUND_FLOOR - FLOOR_CLEAR_HEIGHT - 0.1, 0.05))
    }

    // ground floor
    const door = b.door && b.door.facing === span.side ? b.door : undefined
    if (door) {
      const du = alongSpan(span.side, door.x, door.z)
      const vw = shopfrontWidth(du, span)
      add('shopfront', 'lit', '#ffe0a6', at(du, 1.55, 0.04, vw, 2.5, 0.08))
      add('mullion', 'solid', '#1d1a22', at(du - vw / 4, 1.55, 0.1, 0.12, 2.5, 0.06))
      add('mullion', 'solid', '#1d1a22', at(du + vw / 4, 1.55, 0.1, 0.12, 2.5, 0.06))
      add('door', 'solid', '#17141c', at(du, 1.3, 0.1, 1.5, 2.6, 0.06))
      add('door-frame', 'solid', s.awning, at(du, 2.7, 0.12, 1.8, 0.16, 0.1))
      add('fascia', 'solid', '#17141c', at(du, 3.45, 0.18, vw + 0.6, 0.9, 0.3))
      add('awning', 'solid', s.awning, at(du, 2.95, 0.7, vw, 0.06, 1.3), { rot: span.side === 'S' || span.side === 'N' ? [0.28 * (span.side === 'S' ? 1 : -1), 0, 0] : [0, 0, 0.28 * (span.side === 'W' ? 1 : -1)] })
      add('pilaster', 'solid', s.trim, at(du - vw / 2 - 0.3, 2, 0.065, 0.5, 4, 0.16))
      add('pilaster', 'solid', s.trim, at(du + vw / 2 + 0.3, 2, 0.065, 0.5, 4, 0.16))
    }
    const shopFrom = door ? null : span.from
    if (shopFrom !== null) {
      const bays = Math.max(1, Math.floor(len / 5))
      const bay = len / bays
      for (let i = 0; i < bays; i++) {
        const u = span.from + bay * (i + 0.5)
        const kind = rng.pick(['shop', 'roller', 'roller', 'entry', 'blank'] as const)
        if (kind === 'shop') {
          add('shop-window', 'lit', rng.pick(LIT), at(u, 1.5, 0.04, bay - 1.2, 2.2, 0.08))
          add('awning', 'solid', rng.pick(AWNINGS), at(u, 2.95, 0.6, bay - 1, 0.06, 1.1), { rot: span.side === 'S' || span.side === 'N' ? [0.3 * (span.side === 'S' ? 1 : -1), 0, 0] : [0, 0, 0.3 * (span.side === 'W' ? 1 : -1)] })
        } else if (kind === 'roller') {
          add('roller', 'solid', '#7c7f87', at(u, 1.4, 0.05, bay - 1.2, 2.8, 0.1))
          for (let k = 0; k < 5; k++) add('roller', 'solid', '#5d6068', at(u, 0.4 + k * 0.5, 0.11, bay - 1.2, 0.04, 0.02))
          add('roller', 'solid', '#4b4e55', at(u, 2.95, 0.12, bay - 1, 0.3, 0.24))
        } else if (kind === 'entry') {
          add('entry', 'solid', '#231e28', at(u, 1.25, 0.05, 1.3, 2.5, 0.1))
          add('entry-light', 'lit', '#ffe0a6', at(u, 2.75, 0.1, 0.4, 0.16, 0.16))
        }
        if (i > 0) add('pilaster', 'solid', s.trim, at(span.from + bay * i, 2, 0.06, 0.4, 4, 0.12))
      }
    }
  }
  return parts
}
