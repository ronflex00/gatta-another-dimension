import { colors } from '../../design/tokens'
import { createRng } from './rng'
import { WAX_GROUND, drawFlag, franceFlag, journeyMural, senegalFlag, waxPattern } from './senegal'
import type { Slot } from './signs'
import type { MuralSpec, Shape } from './streetArt'

/** Canvas painters for the personal decals and the journey mural (all original, all generated). */

const display = (n: number, weight = 800, italic = true) => `${italic ? 'italic ' : ''}${weight} ${n}px "Barlow Condensed"`
const mono = (n: number) => `500 ${n}px "IBM Plex Mono"`

/** Largest font size (≤ maxH) at which text fits maxW. */
function fit(ctx: CanvasRenderingContext2D, text: string, font: (n: number) => string, maxW: number, maxH: number) {
  let size = Math.floor(maxH)
  ctx.font = font(size)
  while (size > 6 && ctx.measureText(text).width > maxW) ctx.font = font(--size)
  return size
}

function text(ctx: CanvasRenderingContext2D, t: string, font: (n: number) => string, x: number, y: number, w: number, h: number,
  fill: string, opts: { outline?: string; align?: CanvasTextAlign } = {}) {
  const size = fit(ctx, t, font, w, h)
  ctx.textAlign = opts.align ?? 'center'
  ctx.textBaseline = 'middle'
  const tx = opts.align === 'left' ? x : opts.align === 'right' ? x + w : x + w / 2
  if (opts.outline) {
    ctx.lineJoin = 'round'
    ctx.lineWidth = size * 0.14
    ctx.strokeStyle = opts.outline
    ctx.strokeText(t, tx, y + h / 2)
  }
  ctx.fillStyle = fill
  ctx.fillText(t, tx, y + h / 2)
}

function shapes(ctx: CanvasRenderingContext2D, list: readonly Shape[], x: number, y: number, w: number, h: number) {
  for (const s of list) {
    if (s.kind !== 'poly') continue
    ctx.beginPath()
    s.points.forEach(([px, py], i) => (i ? ctx.lineTo(x + px * w, y + py * h) : ctx.moveTo(x + px * w, y + py * h)))
    ctx.closePath()
    ctx.fillStyle = s.color
    ctx.fill()
  }
}

// ——— DAKAR → BORDEAUX ———

export function drawJourney(ctx: CanvasRenderingContext2D, m: MuralSpec, { x, y, w, h }: Slot) {
  const L = journeyMural(m.size[0], m.size[1])
  // dusk sky in flat cel bands, a big sun, the ocean line between the two cities
  const bands = ['#2a2450', '#4a2f6b', '#8a3f6e', '#e0664f', '#f2a24a']
  bands.forEach((c, i) => {
    ctx.fillStyle = c
    ctx.fillRect(x, y + (h * i) / bands.length, w, h / bands.length + 1)
  })
  ctx.fillStyle = '#ffd36b'
  ctx.beginPath()
  ctx.arc(x + w * 0.5, y + h * 0.62, w * 0.2, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#1f3c6b'
  ctx.fillRect(x, y + h * 0.82, w, h * 0.18)
  ctx.strokeStyle = '#5bbec8'
  ctx.lineWidth = Math.max(2, h * 0.006)
  for (let k = 0; k < 3; k++) {
    ctx.beginPath()
    for (let i = 0; i <= 24; i++) {
      const px = x + (w * i) / 24
      const py = y + h * (0.86 + k * 0.045) + Math.sin(i * 1.3 + k) * h * 0.008
      if (i) ctx.lineTo(px, py)
      else ctx.moveTo(px, py)
    }
    ctx.stroke()
  }
  // a little baobab silhouette on the Dakar side, a tram line on the Bordeaux side
  ctx.fillStyle = '#1b1530'
  const bx = x + w * 0.16
  const by = y + h * 0.82
  ctx.beginPath()
  ctx.moveTo(bx - w * 0.035, by)
  ctx.quadraticCurveTo(bx - w * 0.045, by - h * 0.08, bx - w * 0.02, by - h * 0.12)
  ctx.lineTo(bx + w * 0.02, by - h * 0.12)
  ctx.quadraticCurveTo(bx + w * 0.045, by - h * 0.08, bx + w * 0.035, by)
  ctx.fill()
  for (const a of [-1.1, -0.5, 0, 0.6, 1.1]) {
    ctx.save()
    ctx.translate(bx, by - h * 0.115)
    ctx.rotate(a)
    ctx.fillRect(-w * 0.006, -h * 0.07, w * 0.012, h * 0.07)
    ctx.restore()
  }
  ctx.fillRect(x + w * 0.62, y + h * 0.79, w * 0.3, h * 0.03)
  for (let i = 0; i < 5; i++) ctx.fillRect(x + w * (0.63 + i * 0.06), y + h * 0.75, w * 0.045, h * 0.04)

  // flags with a cream border and a hard drop shadow
  for (const f of L.flags) {
    const fx = x + f.x * w
    const fy = y + f.y * h
    ctx.fillStyle = colors.ink
    ctx.fillRect(fx + w * 0.012, fy + w * 0.012, f.w * w, f.h * h)
    ctx.fillStyle = colors.cream
    ctx.fillRect(fx - w * 0.008, fy - w * 0.008, f.w * w + w * 0.016, f.h * h + w * 0.016)
    drawFlag(ctx, f.country === 'SN' ? senegalFlag() : franceFlag(), fx, fy, f.w * w, f.h * h)
  }

  // the travel line, dotted, and a plane flying east
  ctx.fillStyle = colors.cream
  for (let i = 0; i < L.route.length - 1; i++) {
    const [ax, ay] = L.route[i]!
    const [cx, cy] = L.route[i + 1]!
    for (let t = 0; t < 1; t += 0.5) {
      ctx.beginPath()
      ctx.arc(x + (ax + (cx - ax) * t) * w, y + (ay + (cy - ay) * t) * h, w * 0.007, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  const pl = L.plane
  ctx.save()
  ctx.translate(x + pl.x * w, y + pl.y * h)
  ctx.rotate(pl.angle)
  const s = pl.size * w
  ctx.fillStyle = colors.cream
  ctx.strokeStyle = colors.ink
  ctx.lineWidth = s * 0.08
  ctx.beginPath()
  ctx.moveTo(s * 0.6, 0)
  ctx.lineTo(-s * 0.5, -s * 0.12)
  ctx.lineTo(-s * 0.5, s * 0.12)
  ctx.closePath()
  ctx.moveTo(s * 0.1, 0)
  ctx.lineTo(-s * 0.15, -s * 0.55)
  ctx.lineTo(-s * 0.3, -s * 0.55)
  ctx.lineTo(-s * 0.15, 0)
  ctx.lineTo(-s * 0.3, s * 0.55)
  ctx.lineTo(-s * 0.15, s * 0.55)
  ctx.closePath()
  ctx.moveTo(-s * 0.4, 0)
  ctx.lineTo(-s * 0.55, -s * 0.25)
  ctx.lineTo(-s * 0.6, -s * 0.25)
  ctx.lineTo(-s * 0.52, 0)
  ctx.closePath()
  ctx.stroke()
  ctx.fill()
  ctx.restore()

  for (const t of L.texts) {
    const tx = x + t.x * w
    const ty = y + t.y * h
    if (t.style === 'city') text(ctx, t.text, (n) => display(n), tx, ty, t.w * w, t.h * h, colors.yellow, { outline: colors.ink })
    else if (t.style === 'kicker') text(ctx, t.text, mono, tx, ty, t.w * w, t.h * h, colors.cream)
    else {
      ctx.fillStyle = 'rgba(17,17,22,0.8)'
      ctx.fillRect(tx, ty, t.w * w, t.h * h)
      text(ctx, t.text, mono, tx + t.w * w * 0.04, ty, t.w * w * 0.92, t.h * h * 0.8, colors.cream)
    }
  }
}

// ——— wordless street-art pieces (transparent background) ———

const outlined = (ctx: CanvasRenderingContext2D, fill: string, lw: number) => {
  ctx.lineJoin = 'round'
  ctx.lineWidth = lw
  ctx.strokeStyle = colors.ink
  ctx.fillStyle = fill
  ctx.fill()
  ctx.stroke()
}

/** An abstract round character: a head, two eyes, a grin, paint drips. */
function character(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, fill: string, rng: ReturnType<typeof createRng>) {
  ctx.beginPath()
  ctx.arc(cx, cy, r, 0, Math.PI * 2)
  outlined(ctx, fill, r * 0.12)
  for (const side of [-1, 1]) {
    ctx.beginPath()
    ctx.ellipse(cx + side * r * 0.36, cy - r * 0.12, r * 0.2, r * 0.26, 0, 0, Math.PI * 2)
    outlined(ctx, colors.cream, r * 0.07)
    ctx.beginPath()
    ctx.arc(cx + side * r * 0.36 + r * 0.06, cy - r * 0.08, r * 0.09, 0, Math.PI * 2)
    ctx.fillStyle = colors.ink
    ctx.fill()
  }
  ctx.beginPath()
  ctx.moveTo(cx - r * 0.42, cy + r * 0.34)
  for (let i = 1; i <= 6; i++) ctx.lineTo(cx - r * 0.42 + (i * r * 0.84) / 6, cy + r * (i % 2 ? 0.46 : 0.34))
  ctx.lineWidth = r * 0.08
  ctx.strokeStyle = colors.ink
  ctx.stroke()
  ctx.fillStyle = fill
  for (let k = 0; k < 5; k++) ctx.fillRect(cx + rng.range(-r * 0.7, r * 0.7), cy + r * 0.85, Math.max(2, r * 0.07), rng.range(r * 0.2, r * 0.6))
}

export function drawGlyph(ctx: CanvasRenderingContext2D, m: MuralSpec, { x, y, w, h }: Slot) {
  const rng = createRng(m.seed)
  const fill = rng.pick([colors.yellow, colors.red, colors.cyan])
  ctx.save()
  if (m.glyph === 'face') {
    character(ctx, x + w * 0.5, y + h * 0.42, h * 0.34, fill, rng)
  } else if (m.glyph === 'figure') {
    // a slanted slab, an arrow pointing down the street and the character riding it
    ctx.beginPath()
    ctx.moveTo(x + w * 0.06, y + h * 0.78)
    ctx.lineTo(x + w * 0.2, y + h * 0.18)
    ctx.lineTo(x + w * 0.94, y + h * 0.08)
    ctx.lineTo(x + w * 0.82, y + h * 0.7)
    ctx.closePath()
    outlined(ctx, colors.red, h * 0.03)
    ctx.beginPath()
    ctx.moveTo(x + w * 0.38, y + h * 0.36)
    ctx.lineTo(x + w * 0.66, y + h * 0.32)
    ctx.lineTo(x + w * 0.65, y + h * 0.2)
    ctx.lineTo(x + w * 0.86, y + h * 0.4)
    ctx.lineTo(x + w * 0.67, y + h * 0.6)
    ctx.lineTo(x + w * 0.66, y + h * 0.48)
    ctx.lineTo(x + w * 0.38, y + h * 0.52)
    ctx.closePath()
    outlined(ctx, colors.yellow, h * 0.025)
    character(ctx, x + w * 0.24, y + h * 0.45, h * 0.28, colors.cream, rng)
  } else if (m.glyph === 'chevrons') {
    const n = 9
    const cw = w / n
    for (let i = 0; i < n; i++) {
      ctx.beginPath()
      ctx.moveTo(x + i * cw, y + h * 0.1)
      ctx.lineTo(x + i * cw + cw * 0.5, y + h * 0.1)
      ctx.lineTo(x + i * cw + cw, y + h * 0.5)
      ctx.lineTo(x + i * cw + cw * 0.5, y + h * 0.9)
      ctx.lineTo(x + i * cw, y + h * 0.9)
      ctx.lineTo(x + i * cw + cw * 0.5, y + h * 0.5)
      ctx.closePath()
      outlined(ctx, [colors.red, colors.cream, colors.yellow][i % 3]!, h * 0.04)
    }
  } else {
    // emblem: a ring with ball seams, painted on the court floor
    const cx = x + w / 2
    const cy = y + h / 2
    const r = Math.min(w, h) * 0.44
    ctx.lineWidth = r * 0.09
    ctx.strokeStyle = colors.cream
    ctx.beginPath()
    ctx.arc(cx, cy, r, 0, Math.PI * 2)
    ctx.stroke()
    ctx.fillStyle = colors.red
    ctx.beginPath()
    ctx.arc(cx, cy, r * 0.62, 0, Math.PI * 2)
    ctx.fill()
    ctx.lineWidth = r * 0.06
    ctx.strokeStyle = colors.ink
    ctx.beginPath()
    ctx.moveTo(cx - r * 0.62, cy)
    ctx.lineTo(cx + r * 0.62, cy)
    ctx.moveTo(cx, cy - r * 0.62)
    ctx.lineTo(cx, cy + r * 0.62)
    ctx.stroke()
    for (const side of [-1, 1]) {
      ctx.beginPath()
      ctx.arc(cx + side * r * 0.95, cy, r * 0.62, Math.PI - 0.9, Math.PI + 0.9, side < 0)
      ctx.stroke()
    }
  }
  ctx.restore()
}

// ——— RECHERCHE ALTERNANCE poster ———

/** The poster's lines with their box height (share of the poster's height). */
export const POSTER_LINES = [
  { text: 'RECHERCHE', h: 0.16 },
  { text: 'ALTERNANCE', h: 0.14 },
  { text: 'DEV FRONT', h: 0.14 },
  { text: '/ UI-UX', h: 0.12 },
  { text: 'BORDEAUX · PARLONS-EN', h: 0.05 },
  { text: '[E]  CV & CONTACT', h: 0.11 },
  { text: 'GATTA', h: 0.06 },
] as const

export function drawPoster(ctx: CanvasRenderingContext2D, _m: MuralSpec, { x, y, w, h }: Slot) {
  ctx.fillStyle = colors.cream
  ctx.fillRect(x, y, w, h)
  ctx.fillStyle = colors.ink
  ctx.fillRect(x, y, w, h * 0.2)
  text(ctx, 'RECHERCHE', (n) => display(n), x + w * 0.06, y + h * 0.02, w * 0.88, h * 0.16, colors.yellow)
  ctx.fillStyle = colors.red
  ctx.fillRect(x, y + h * 0.2, w, h * 0.17)
  text(ctx, 'ALTERNANCE', (n) => display(n), x + w * 0.05, y + h * 0.215, w * 0.9, h * 0.14, colors.cream)
  text(ctx, 'DEV FRONT', (n) => display(n, 800), x + w * 0.06, y + h * 0.4, w * 0.88, h * 0.14, colors.ink)
  text(ctx, '/ UI-UX', (n) => display(n, 800), x + w * 0.06, y + h * 0.54, w * 0.88, h * 0.12, colors.red)
  ctx.fillStyle = colors.ink
  ctx.fillRect(x + w * 0.08, y + h * 0.68, w * 0.84, Math.max(2, h * 0.006))
  text(ctx, 'BORDEAUX · PARLONS-EN', mono, x + w * 0.08, y + h * 0.7, w * 0.84, h * 0.05, colors.ink)
  // the call to action, like a sticker
  ctx.save()
  ctx.translate(x + w * 0.5, y + h * 0.84)
  ctx.rotate(-0.05)
  ctx.fillStyle = colors.yellow
  ctx.fillRect(-w * 0.4, -h * 0.065, w * 0.8, h * 0.13)
  ctx.strokeStyle = colors.ink
  ctx.lineWidth = Math.max(2, w * 0.012)
  ctx.strokeRect(-w * 0.4, -h * 0.065, w * 0.8, h * 0.13)
  text(ctx, '[E]  CV & CONTACT', (n) => display(n, 700, false), -w * 0.37, -h * 0.055, w * 0.74, h * 0.11, colors.ink)
  ctx.restore()
  text(ctx, 'GATTA', (n) => display(n), x + w * 0.62, y + h * 0.93, w * 0.34, h * 0.06, colors.red)
  // tape at the corners
  ctx.fillStyle = 'rgba(230,220,200,0.8)'
  for (const [tx, ty, a] of [[0.04, 0.02, -0.6], [0.96, 0.02, 0.6]] as const) {
    ctx.save()
    ctx.translate(x + w * tx, y + h * ty)
    ctx.rotate(a)
    ctx.fillRect(-w * 0.1, -h * 0.015, w * 0.2, h * 0.03)
    ctx.restore()
  }
}

// ——— car rapide side panel ———

export function drawCarPanel(ctx: CanvasRenderingContext2D, m: MuralSpec, { x, y, w, h }: Slot) {
  const rng = createRng(m.seed)
  ctx.fillStyle = '#2c64b0'
  ctx.fillRect(x, y, w, h)
  // yellow zigzag band, red triangles, cream dots: a painted-by-hand rhythm
  ctx.fillStyle = '#f0c02e'
  ctx.beginPath()
  ctx.moveTo(x, y + h * 0.55)
  const teeth = 18
  for (let i = 0; i <= teeth; i++) ctx.lineTo(x + (w * i) / teeth, y + h * (i % 2 ? 0.35 : 0.6))
  ctx.lineTo(x + w, y + h * 0.75)
  ctx.lineTo(x, y + h * 0.75)
  ctx.fill()
  ctx.fillStyle = colors.red
  for (let i = 0; i < teeth; i += 2) {
    const px = x + (w * (i + 1)) / teeth
    ctx.beginPath()
    ctx.moveTo(px - w * 0.012, y + h * 0.75)
    ctx.lineTo(px + w * 0.012, y + h * 0.75)
    ctx.lineTo(px, y + h * 0.95)
    ctx.fill()
  }
  ctx.fillStyle = colors.cream
  for (let i = 0; i < 24; i++) {
    ctx.beginPath()
    ctx.arc(x + w * (0.02 + i * 0.042), y + h * 0.15 + rng.range(-1, 1), h * 0.05, 0, Math.PI * 2)
    ctx.fill()
  }
  // the "221" roundel (Senegal's calling code) and a small green star
  ctx.fillStyle = colors.cream
  ctx.beginPath()
  ctx.arc(x + w * 0.5, y + h * 0.5, h * 0.38, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = colors.red
  ctx.lineWidth = h * 0.06
  ctx.stroke()
  text(ctx, '221', (n) => display(n), x + w * 0.5 - h * 0.3, y + h * 0.22, h * 0.6, h * 0.5, '#00853F')
}

// ——— the painting on the easel ———

export function drawPainting(ctx: CanvasRenderingContext2D, m: MuralSpec, { x, y, w, h }: Slot) {
  const rng = createRng(m.seed)
  ctx.fillStyle = '#f4ead8'
  ctx.fillRect(x, y, w, h)
  const pal = [colors.red, colors.yellow, colors.cyan, '#7d4bb3', '#f07a3c', colors.ink]
  ctx.fillStyle = colors.yellow
  ctx.beginPath()
  ctx.arc(x + w * 0.62, y + h * 0.35, w * 0.22, 0, Math.PI * 2)
  ctx.fill()
  ctx.lineCap = 'round'
  for (let k = 0; k < 9; k++) {
    ctx.strokeStyle = rng.pick(pal)
    ctx.lineWidth = rng.range(w * 0.03, w * 0.08)
    ctx.beginPath()
    const y0 = y + h * rng.range(0.15, 0.9)
    ctx.moveTo(x + w * rng.range(0.05, 0.3), y0)
    ctx.quadraticCurveTo(x + w * rng.range(0.3, 0.7), y0 + h * rng.range(-0.2, 0.2), x + w * rng.range(0.6, 0.95), y0 + h * rng.range(-0.1, 0.1))
    ctx.stroke()
  }
}

// ——— wax-inspired awning ———

export function drawWax(ctx: CanvasRenderingContext2D, m: MuralSpec, { x, y, w, h }: Slot) {
  ctx.fillStyle = WAX_GROUND
  ctx.fillRect(x, y, w, h)
  const tile = h * 0.8
  const motifA = waxPattern(m.seed)
  const motifB = waxPattern(m.seed + 1)
  ctx.save()
  ctx.beginPath()
  ctx.rect(x, y, w, h)
  ctx.clip()
  let i = 0
  for (let tx = x; tx < x + w; tx += tile, i++) shapes(ctx, i % 2 ? motifB : motifA, tx, y + (h - tile) / 2, tile, tile)
  ctx.restore()
  // the outer edge (bottom of the slot): a scalloped cream trim
  ctx.fillStyle = colors.cream
  ctx.fillRect(x, y + h * 0.9, w, h * 0.1)
  ctx.fillStyle = '#F28C28'
  const sc = h * 0.1
  for (let sx = x; sx < x + w; sx += sc * 2) {
    ctx.beginPath()
    ctx.arc(sx + sc, y + h * 0.9, sc * 0.6, 0, Math.PI)
    ctx.fill()
  }
}
