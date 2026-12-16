import { colors } from '../../design/tokens'
import { placer, publicSpans } from './buildingKit'
import { buildings, walkables, type Facing } from './district'
import { personalArt, type ArtKind, type Glyph } from './personal'
import { createRng } from './rng'

/**
 * Procedural street art: each mural is a seeded composition of flat shapes (bands, sunbursts,
 * circles, zigzags, stars, drips) around an abstract character, without words (Phase 6: the city
 * keeps its readable text for the section signs). Coordinates are normalised to the wall
 * (0…1, y down) and drawn into the mural atlas by streetArtCanvas.ts.
 */

export interface MuralSpec {
  id: string
  /** Building whose blank facade carries the mural (absent for small decals). */
  building?: string
  side?: Facing
  seed: number
  pos: [number, number, number]
  /** Wall area in metres (width, height). */
  size: [number, number]
  rotY: number
  /** Lean back from vertical (awnings, easel canvas). */
  tilt?: number
  pixels: [number, number]
  /** What is painted: a seeded composition (default), the journey mural or a personal decal. */
  art?: 'auto' | 'journey' | ArtKind
  glyph?: Glyph
  /** Seeded murals: an abstract character on the focal disc, or bold arrows around a target. */
  motif?: 'character' | 'arrows'
  text?: string
}

export type Shape =
  | { kind: 'poly'; points: [number, number][]; color: string }
  | { kind: 'circle'; points: [[number, number], [number, number]]; color: string }
  | { kind: 'stroke'; points: [number, number][]; color: string; width: number }
  | { kind: 'tag'; points: [[number, number]]; color: string; outline: string; text: string; size: number; tilt: number }

const ROT: Record<Facing, number> = { S: 0, N: Math.PI, E: Math.PI / 2, W: -Math.PI / 2 }
const PX_PER_M = 64
/** Decal resolution: text-heavy pieces get more pixels per metre. */
const ART_PX: Record<ArtKind, number> = { glyph: 96, poster: 256, car: 128, canvas: 256, wax: 96 }
/** The blank wall facing the plaza beside Parcours carries the DAKAR → BORDEAUX mural. */
const JOURNEY_WALL = 'plaza-sw'
/** The dead end of the alley gets the one big character; the other walls get arrows. */
const CHARACTER_WALL = 'alley-end'
const PALETTE = [colors.red, colors.yellow, colors.cyan, colors.cream, colors.ink, '#7d4bb3', '#f07a3c']

export function muralSpecs(): MuralSpec[] {
  const walls = buildings.filter((b) => b.mural).map((b): MuralSpec => {
    const span = publicSpans(b, walkables).find((s) => s.side === b.mural)!
    const len = span.to - span.from
    const w = Math.min(len - 1, 24)
    const h = Math.min(b.height - 2.2, 8)
    const { pos } = placer(b, span.side)((span.from + span.to) / 2, 0.6 + h / 2, 0.02, w, h, 0.01)
    return {
      id: `mural-${b.id}`, building: b.id, side: span.side, seed: b.seed * 31, pos, size: [w, h], rotY: ROT[span.side],
      pixels: [Math.round(w * PX_PER_M), Math.round(h * PX_PER_M)],
      art: b.id === JOURNEY_WALL ? 'journey' : 'auto',
      motif: b.id === CHARACTER_WALL ? 'character' : 'arrows',
    }
  })
  const decals = personalArt().map((a, i): MuralSpec => ({
    id: a.id, seed: 700 + i * 13, pos: a.pos, size: a.size, rotY: a.rotY, art: a.art,
    ...(a.tilt !== undefined ? { tilt: a.tilt } : {}),
    ...(a.text ? { text: a.text } : {}),
    ...(a.glyph ? { glyph: a.glyph } : {}),
    pixels: [Math.round(a.size[0] * ART_PX[a.art]), Math.round(a.size[1] * ART_PX[a.art])],
  }))
  return [...walls, ...decals]
}

export function muralShapes(m: MuralSpec): Shape[] {
  const rng = createRng(m.seed)
  const shapes: Shape[] = []
  const pick = () => rng.pick(PALETTE)
  const aspect = m.size[0] / m.size[1]
  // background: two or three diagonal colour bands
  const bands = rng.int(2, 3)
  let prev = 0
  for (let i = 0; i < bands; i++) {
    const next = i === bands - 1 ? 1.05 : prev + rng.range(0.25, 0.45)
    const skew = rng.range(-0.25, 0.25)
    shapes.push({ kind: 'poly', color: pick(), points: [[prev - 0.05, -0.05], [next, -0.05], [next + skew, 1.05], [prev - 0.05 + skew, 1.05]].map(([x, y]) => [clamp(x!), y!] as [number, number]) })
    prev = next
  }
  // sunburst behind the focal point
  const fx = rng.range(0.3, 0.7)
  const fy = rng.range(0.35, 0.6)
  const rays = rng.int(8, 14)
  const rayColor = pick()
  for (let i = 0; i < rays; i += 2) {
    const a0 = (i / rays) * Math.PI * 2
    const a1 = ((i + 1) / rays) * Math.PI * 2
    const r = 0.9
    shapes.push({ kind: 'poly', color: rayColor, points: [[fx, fy], [clamp(fx + Math.cos(a0) * r / aspect), clamp(fy + Math.sin(a0) * r)], [clamp(fx + Math.cos(a1) * r / aspect), clamp(fy + Math.sin(a1) * r)]] })
  }
  // big disc + ring
  const rad = rng.range(0.18, 0.3)
  shapes.push({ kind: 'circle', color: pick(), points: [[fx, fy], [clamp(fx + rad / aspect), fy]] })
  shapes.push({ kind: 'circle', color: colors.ink, points: [[fx, fy], [clamp(fx + rad * 0.72 / aspect), fy]] })
  // zigzags
  for (let k = rng.int(1, 3); k > 0; k--) {
    const y0 = rng.range(0.1, 0.9)
    const pts: [number, number][] = []
    for (let x = 0; x <= 1.0001; x += 0.08) pts.push([x, clamp(y0 + (pts.length % 2 ? 0.05 : -0.05))])
    shapes.push({ kind: 'stroke', color: pick(), width: rng.range(0.012, 0.025), points: pts })
  }
  // stars
  for (let k = rng.int(3, 6); k > 0; k--) {
    const cx = rng.range(0.05, 0.95)
    const cy = rng.range(0.08, 0.92)
    const r = rng.range(0.03, 0.07)
    const pts: [number, number][] = []
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 - Math.PI / 2
      const rr = i % 2 ? r * 0.45 : r
      pts.push([clamp(cx + (Math.cos(a) * rr) / aspect), clamp(cy + Math.sin(a) * rr)])
    }
    shapes.push({ kind: 'poly', color: pick(), points: pts })
  }
  if (m.motif !== 'character') {
    // bold arrows flying out of the focal target
    for (let k = rng.int(2, 3), i = 0; i < k; i++) {
      const a = rng.range(0, Math.PI * 2)
      const len = rng.range(0.3, 0.45)
      const sx = (v: number, wv: number) => clamp(fx + (Math.cos(a) * v - Math.sin(a) * wv) / aspect)
      const sy = (v: number, wv: number) => clamp(fy + Math.sin(a) * v + Math.cos(a) * wv)
      const r0 = rad * 1.1
      const t = 0.035
      const pts: [number, number][] = [[r0, -t], [len - 0.06, -t], [len - 0.06, -t * 2.6], [len + 0.04, 0], [len - 0.06, t * 2.6], [len - 0.06, t], [r0, t]]
      shapes.push({ kind: 'poly', color: rng.pick([colors.cream, colors.yellow, colors.red]), points: pts.map(([v, wv]) => [sx(v, wv), sy(v, wv)] as [number, number]) })
    }
    shapes.push({ kind: 'circle', color: pick(), points: [[fx, fy], [clamp(fx + (rad * 0.36) / aspect), fy]] })
    return shapes
  }
  // the focal disc becomes an abstract character: two eyes, a grin, paint drips below
  const eye = rad * 0.2
  for (const side of [-1, 1]) {
    const ex = clamp(fx + (side * rad * 0.34) / aspect)
    const ey = clamp(fy - rad * 0.12)
    shapes.push({ kind: 'circle', color: colors.cream, points: [[ex, ey], [clamp(ex + eye / aspect), ey]] })
    shapes.push({ kind: 'circle', color: colors.ink, points: [[clamp(ex + (eye * 0.25) / aspect), ey], [clamp(ex + (eye * 0.75) / aspect), ey]] })
  }
  const grin: [number, number][] = []
  for (let i = 0; i <= 6; i++) grin.push([clamp(fx + ((i / 6 - 0.5) * rad * 0.9) / aspect), clamp(fy + rad * 0.32 + (i % 2 ? rad * 0.1 : 0))])
  const dripColor = rng.pick([colors.cream, colors.yellow, colors.red, colors.cyan])
  shapes.push({ kind: 'stroke', color: dripColor, width: 0.018, points: grin })
  for (let k = rng.int(4, 8); k > 0; k--) {
    const x = clamp(fx + rng.range(-rad, rad) / aspect)
    const y = clamp(fy + rad * rng.range(0.8, 1))
    shapes.push({ kind: 'stroke', color: dripColor, width: 0.006, points: [[x, y], [x, clamp(y + rng.range(0.05, 0.2))]] })
  }
  return shapes
}

const clamp = (v: number) => Math.min(1.05, Math.max(-0.05, v))
