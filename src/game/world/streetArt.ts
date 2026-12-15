import { colors } from '../../design/tokens'
import { placer, publicSpans } from './buildingKit'
import { buildings, walkables, type Facing } from './district'
import { personalArt, type ArtKind } from './personal'
import { createRng } from './rng'

/**
 * Procedural street art: each mural is a seeded composition of flat shapes (bands, sunbursts,
 * circles, zigzags, stars, drips) and an original tag. Coordinates are normalised to the wall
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
const ART_PX: Record<ArtKind, number> = { tag: 128, poster: 256, car: 128, canvas: 256, wax: 96 }
/** The blank wall facing the plaza beside Parcours carries the DAKAR → BORDEAUX mural. */
const JOURNEY_WALL = 'plaza-sw'
/** The wall behind the hoop carries the GATTA signature. */
const COURT_WALL = 'lot-n'
const PALETTE = [colors.red, colors.yellow, colors.cyan, colors.cream, colors.ink, '#7d4bb3', '#f07a3c']
/** Original words only: the project's name and its themes. */
const TAGS = ['GATTA', 'REBEL', 'DIMENSION', 'DAKAR → BDX', '221', 'CODE', 'HOOP']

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
      ...(b.id === COURT_WALL ? { text: 'GATTA' } : {}),
    }
  })
  const decals = personalArt().map((a, i): MuralSpec => ({
    id: a.id, seed: 700 + i * 13, pos: a.pos, size: a.size, rotY: a.rotY, art: a.art,
    ...(a.tilt !== undefined ? { tilt: a.tilt } : {}),
    ...(a.text ? { text: a.text } : {}),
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
  // the tag, then paint drips below it
  const tagColor = rng.pick([colors.cream, colors.yellow, colors.red, colors.cyan])
  shapes.push({ kind: 'tag', color: tagColor, outline: colors.ink, text: m.text ?? rng.pick(TAGS), size: rng.range(0.28, 0.42), tilt: rng.range(-0.12, 0.08), points: [[fx, fy]] })
  for (let k = rng.int(4, 8); k > 0; k--) {
    const x = clamp(fx + rng.range(-0.3, 0.3))
    const y = clamp(fy + rng.range(0.08, 0.18))
    shapes.push({ kind: 'stroke', color: tagColor, width: 0.006, points: [[x, y], [x, clamp(y + rng.range(0.05, 0.2))]] })
  }
  return shapes
}

const clamp = (v: number) => Math.min(1.05, Math.max(-0.05, v))
