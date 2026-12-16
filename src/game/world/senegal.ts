import { education } from '../../data/portfolio'
import { createRng } from './rng'
import type { Shape } from './streetArt'

/**
 * Senegal at the Parcours building: the flag (geometry checked against the reference drawing),
 * the French flag for the Bordeaux end, the flag wave (TS + GLSL twins), a generated
 * wax-inspired pattern and the layout of the "DAKAR → BORDEAUX" mural.
 *
 * Flag of Senegal: 2:3, three equal vertical bands green / yellow / red, a green five-pointed
 * star centred in the yellow band, one point up, circumradius 1/6 of the height.
 * Colours from https://commons.wikimedia.org/wiki/File:Flag_of_Senegal.svg (no legal colour
 * specification exists, see https://crwflags.com/fotw/flags/sn.html).
 */

export const SENEGAL = { green: '#00853F', yellow: '#FDEF42', red: '#E31B23' } as const
export const FRANCE = { blue: '#0055A4', white: '#FFFFFF', red: '#EF4135' } as const

export interface FlagSpec {
  /** Width / height. */
  aspect: number
  /** Vertical bands, x in flag widths (0 = hoist). */
  bands: { x0: number; x1: number; color: string }[]
  /** Star in flag units: x in widths, y in heights, y down. */
  star?: { cx: number; cy: number; r: number; color: string; points: [number, number][] }
}

const tricolour = (a: string, b: string, c: string) => [a, b, c].map((color, i) => ({ x0: i / 3, x1: (i + 1) / 3, color }))

export function senegalFlag(): FlagSpec {
  const aspect = 3 / 2
  const r = 1 / 6 // of the height
  const inner = r * (Math.sin(Math.PI / 10) / Math.sin((3 * Math.PI) / 10)) // regular pentagram
  const points: [number, number][] = []
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5
    const rr = i % 2 ? inner : r
    // radius in heights; convert x to widths
    points.push([0.5 + (Math.cos(a) * rr) / aspect, 0.5 + Math.sin(a) * rr])
  }
  return {
    aspect,
    bands: tricolour(SENEGAL.green, SENEGAL.yellow, SENEGAL.red),
    star: { cx: 0.5, cy: 0.5, r, color: SENEGAL.green, points },
  }
}

export function franceFlag(): FlagSpec {
  return { aspect: 3 / 2, bands: tricolour(FRANCE.blue, FRANCE.white, FRANCE.red) }
}

/** Draws a flag into a 2D canvas rectangle. */
export function drawFlag(ctx: CanvasRenderingContext2D, f: FlagSpec, x: number, y: number, w: number, h: number) {
  for (const b of f.bands) {
    ctx.fillStyle = b.color
    // overlap by a pixel so no seam shows between bands
    ctx.fillRect(x + b.x0 * w, y, (b.x1 - b.x0) * w + 1, h)
  }
  if (f.star) {
    ctx.beginPath()
    f.star.points.forEach(([px, py], i) => (i ? ctx.lineTo(x + px * w, y + py * h) : ctx.moveTo(x + px * w, y + py * h)))
    ctx.closePath()
    ctx.fillStyle = f.star.color
    ctx.fill()
  }
}

// ——— wave ———

const WAVE_AMP = 0.12

/** Out-of-plane offset (metres) of a flag point at u (0 = hoist, 1 = fly end) and time t (s). */
export function flagWave(u: number, t: number): number {
  return WAVE_AMP * u * (0.8 * Math.sin(6 * u - 3 * t) + 0.2 * Math.sin(11 * u - 4.3 * t + 1))
}

/** GLSL twin of flagWave. */
export const FLAG_WAVE_GLSL = /* glsl */ `
float flagWave(float u, float t) {
  return ${WAVE_AMP.toFixed(3)} * u * (0.8 * sin(6.0 * u - 3.0 * t) + 0.2 * sin(11.0 * u - 4.3 * t + 1.0));
}
`

// ——— wax-inspired pattern ———

/** Wax-print-inspired palette: saturated, warm, with an indigo ground. */
const WAX = ['#F28C28', '#F7C843', '#1F8A70', '#C2185B', '#FFF4E6', '#E8462E']
export const WAX_GROUND = '#25306B'

/** A generated, tileable motif (concentric discs, leaves, dots); never a copied wax design. */
export function waxPattern(seed: number): Shape[] {
  const rng = createRng(seed)
  const out: Shape[] = []
  const ring = (cx: number, cy: number, r: number, color: string, n = 20): Shape => ({
    kind: 'poly', color, points: Array.from({ length: n }, (_, i) => {
      const a = (i / n) * Math.PI * 2
      return [cx + Math.cos(a) * r, cy + Math.sin(a) * r] as [number, number]
    }),
  })
  // two large concentric medallions, alternating colours
  for (const [cx, cy] of [[0.27, 0.3], [0.73, 0.72]] as const) {
    const rings = rng.int(3, 4)
    for (let k = 0; k < rings; k++) out.push(ring(cx, cy, 0.24 * (1 - k / (rings + 0.5)), rng.pick(WAX)))
  }
  // leaves (lens shapes) around the free corners
  for (const [cx, cy] of [[0.73, 0.22], [0.27, 0.78]] as const) {
    const color = rng.pick(WAX)
    const tilt = rng.range(0, Math.PI)
    for (let k = 0; k < 4; k++) {
      const a = tilt + (k * Math.PI) / 2
      const pts: [number, number][] = []
      for (let i = 0; i <= 8; i++) {
        const t = i / 8
        const along = t * 0.17
        const side = Math.sin(t * Math.PI) * 0.045
        pts.push([cx + Math.cos(a) * along - Math.sin(a) * side, cy + Math.sin(a) * along + Math.cos(a) * side])
      }
      for (let i = 7; i > 0; i--) {
        const t = i / 8
        const along = t * 0.17
        const side = -Math.sin(t * Math.PI) * 0.045
        pts.push([cx + Math.cos(a) * along - Math.sin(a) * side, cy + Math.sin(a) * along + Math.cos(a) * side])
      }
      out.push({ kind: 'poly', color, points: pts })
    }
  }
  // dot rows between the motifs
  const dot = rng.pick(WAX)
  for (let i = 0; i < 6; i++) out.push(ring(0.08 + i * 0.168, 0.52 - (i - 2.5) * 0.02, 0.022, dot, 8))
  return out
}

// ——— the DAKAR → BORDEAUX mural ———

export interface MuralBox { x: number; y: number; w: number; h: number }
export interface MuralText extends MuralBox { text: string; style: 'city' | 'date' | 'kicker' }
export interface JourneyMural {
  texts: MuralText[]
  flags: (MuralBox & { country: 'SN' | 'FR' })[]
  /** Dotted travel line, wall units (0…1, y down). */
  route: [number, number][]
  plane: { x: number; y: number; angle: number; size: number }
}

const confirmLabel = (place: string) => {
  const e = education.find((x) => x.place === place)
  if (!e) return 'DATES À CONFIRMER'
  const period = e.period.replace(/\s/g, '')
  return e.status === 'draft' ? `${period} · À CONFIRMER` : period
}

/** Layout of the journey mural on a w×h metre wall, in wall units (0…1, y down). */
export function journeyMural(wallW: number, wallH: number): JourneyMural {
  // flags keep their 2:3 shape in metres whatever the wall's proportions
  const flagH = (fw: number) => (fw * wallW) / (1.5 * wallH)
  const sn = { country: 'SN' as const, x: 0.06, y: 0.17, w: 0.36, h: flagH(0.36) }
  const fr = { country: 'FR' as const, x: 0.66, y: 0.21, w: 0.26, h: flagH(0.26) }
  const below = Math.max(sn.y + sn.h, fr.y + fr.h)
  const routeY = below + 0.08
  const route: [number, number][] = []
  for (let i = 0; i <= 16; i++) {
    const t = i / 16
    route.push([0.22 + t * (0.79 - 0.22), routeY - Math.sin(t * Math.PI) * 0.07])
  }
  const mid = route[11]!
  const prev = route[10]!
  const cityY = routeY + 0.07
  return {
    texts: [
      // painted letters stay under the section signs' (those are the most legible text in the city)
      { text: 'PARCOURS', style: 'kicker', x: 0.3, y: 0.06, w: 0.4, h: 0.05 },
      { text: 'DAKAR', style: 'city', x: 0.04, y: cityY, w: 0.42, h: 0.055 },
      { text: 'BORDEAUX', style: 'city', x: 0.54, y: cityY, w: 0.42, h: 0.055 },
      { text: confirmLabel('Sénégal'), style: 'date', x: 0.04, y: cityY + 0.07, w: 0.42, h: 0.04 },
      { text: confirmLabel('Bordeaux'), style: 'date', x: 0.54, y: cityY + 0.07, w: 0.42, h: 0.04 },
    ],
    flags: [sn, fr],
    route,
    plane: { x: mid[0], y: mid[1], angle: Math.atan2((mid[1] - prev[1]) * wallH, (mid[0] - prev[0]) * wallW), size: 0.07 },
  }
}
