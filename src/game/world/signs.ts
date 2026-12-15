import { sections } from '../../data/portfolio'
import { colors } from '../../design/tokens'
import { alongSpan, buildingParts, placer, publicSpans, shopfrontWidth } from './buildingKit'
import { COURT_SIGN } from './courtLot'
import { buildings, landmarks, walkables, type Facing } from './district'
import { createRng } from './rng'

/** A neon sign drawn into the sign atlas and shown on a quad in the district. */
export interface SignSpec {
  id: string
  text: string
  sub?: string
  section?: string
  style: 'fascia' | 'blade'
  color: string
  pos: [number, number, number]
  /** Quad size in metres (width, height). */
  size: [number, number]
  rotY: number
  /** Atlas slot size in pixels. */
  pixels: [number, number]
  /** 0 = steady; otherwise this sign stutters like a failing tube. */
  flicker: number
}

/** Real brands never appear on signs (checked by the tests). */
export const BRAND_BLOCKLIST = ['nike', 'adidas', 'supreme', 'jordan', 'coca', 'pepsi', 'mcdonald', 'starbucks', 'kfc', 'burger king', 'puma', 'redbull', 'red bull']

/** Original shop names for the projecting blade signs. */
const SHOP_NAMES = ['CAFÉ', 'RAMEN', 'HÔTEL', 'LAVERIE', 'DISQUES', 'BARBIER', 'PHO 221', 'NUIT', 'KARAOKÉ', 'ATELIER', 'TACOS', 'ÉPICES', 'SNEAKS', 'VINYLE', 'GRILL']
const NEONS = [colors.red, colors.yellow, colors.cyan]
const ACCENT: Record<string, string> = {
  about: colors.red, projects: colors.yellow, experience: colors.cyan, skills: colors.red,
  education: colors.yellow, journey: colors.cyan, hobbies: colors.red, contact: colors.yellow,
}
const ROT: Record<Facing, number> = { S: 0, N: Math.PI, E: Math.PI / 2, W: -Math.PI / 2 }
const PX_PER_M = 128

export function signSpecs(): SignSpec[] {
  const out: SignSpec[] = []
  for (const l of landmarks) {
    const span = publicSpans(l, walkables).find((sp) => sp.side === l.door.facing)!
    const du = alongSpan(span.side, l.door.x, l.door.z)
    const w = Math.min(shopfrontWidth(du, span), 6.5)
    const meta = sections.find((s) => s.id === l.section)!
    const { pos } = placer(l, span.side)(du, 3.45, 0.35, w, 0.72, 0.02)
    out.push({
      id: `fascia-${l.section}`, text: meta.title.toUpperCase(), sub: meta.kicker, section: l.section, style: 'fascia',
      color: ACCENT[l.section] ?? colors.red, pos, size: [w, 0.72], rotY: ROT[span.side],
      pixels: [Math.round(w * PX_PER_M), Math.round(0.72 * PX_PER_M)], flicker: 0,
    })
  }
  out.push({
    id: 'court', text: COURT_SIGN.text, sub: COURT_SIGN.sub, style: 'fascia', color: colors.yellow,
    pos: COURT_SIGN.pos, size: COURT_SIGN.size, rotY: COURT_SIGN.rotY,
    pixels: [Math.round(COURT_SIGN.size[0] * PX_PER_M), Math.round(COURT_SIGN.size[1] * PX_PER_M)], flicker: 0,
  })
  const rng = createRng(2211)
  const names = [...SHOP_NAMES]
  for (const b of buildings) {
    for (const p of buildingParts(b, publicSpans(b, walkables))) {
      if (p.tag !== 'blade-bracket' || p.pos[1] < 5) continue // one blade per upper bracket
      const alongX = p.size[2] > p.size[0] // bracket depth runs along z → facade faces N/S
      const text = names.splice(rng.int(0, names.length - 1), 1)[0] ?? 'BAR'
      out.push({
        id: `blade-${b.id}`, text, style: 'blade', color: rng.pick(NEONS),
        pos: [p.pos[0], 5.4, p.pos[2]], size: [0.9, 2.1], rotY: alongX ? Math.PI / 2 : 0,
        pixels: [Math.round(0.9 * PX_PER_M), Math.round(2.1 * PX_PER_M)], flicker: rng.chance(0.2) ? rng.range(1, 9) : 0,
      })
    }
  }
  return out
}

export interface Slot { x: number; y: number; w: number; h: number }

/** Shelf packing of pixel rectangles into a square atlas (2 px gutter so filtering never bleeds). */
export function atlasLayout(sizes: readonly (readonly [number, number])[], atlas: number, gutter = 2): Slot[] {
  const order = sizes.map((_, i) => i).sort((a, b) => sizes[b]![1] - sizes[a]![1])
  const slots: Slot[] = new Array(sizes.length)
  let x = 0
  let y = 0
  let shelf = 0
  for (const i of order) {
    const [w, h] = sizes[i]!
    if (w + gutter > atlas) throw new Error(`atlas slot ${w}×${h} wider than the ${atlas}px atlas`)
    if (x + w + gutter > atlas) { x = 0; y += shelf; shelf = 0 }
    if (y + h + gutter > atlas) throw new Error(`atlas full: cannot place ${w}×${h}`)
    slots[i] = { x: x + gutter / 2, y: y + gutter / 2, w, h }
    x += w + gutter
    shelf = Math.max(shelf, h + gutter)
  }
  return slots
}

type Measure = (text: string, size: number) => number

export interface FasciaLayout { titleSize: number; titleX: number; subSize: number; subX: number }

/**
 * Fits a fascia's title (left) and kicker (right-aligned) in a w×h pixel slot, shrinking the
 * kicker first, then the title, so they never touch. Each `measure(text, px)` returns a text width
 * in its own font (title: display face, kicker: mono).
 */
export function fasciaLayout(measureTitle: Measure, measureSub: Measure, w: number, h: number, text: string, sub?: string): FasciaLayout {
  const pad = 22
  const gap = 24
  const subX = w - 20
  let subSize = Math.floor(h * 0.2)
  const kicker = sub?.toUpperCase() ?? ''
  // the kicker may take at most 40% of the width
  while (kicker && measureSub(kicker, subSize) > w * 0.4 && subSize > 8) subSize--
  const subW = kicker ? measureSub(kicker, subSize) + gap : 0
  let titleSize = Math.floor(h * 0.62)
  while (measureTitle(text, titleSize) > w - subW - pad - 20 && titleSize > 8) titleSize--
  return { titleSize, titleX: pad, subSize, subX }
}
