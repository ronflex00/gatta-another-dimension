import { describe, expect, it } from 'vitest'
import { sections } from '../../data/portfolio'
import { atlasLayout, BRAND_BLOCKLIST, fasciaLayout, signSpecs } from './signs'
import { COURT_SIGN } from './courtLot'
import { landmarks } from './district'

const specs = signSpecs()

describe('signSpecs', () => {
  it('hangs each section title above its landmark door', () => {
    for (const l of landmarks) {
      const title = sections.find((s) => s.id === l.section)!.title
      const sign = specs.find((s) => s.style === 'fascia' && s.section === l.section)
      expect(sign, l.section).toBeTruthy()
      expect(sign!.text).toBe(title.toUpperCase())
      expect(Math.hypot(sign!.pos[0] - l.door.x, sign!.pos[2] - l.door.z)).toBeLessThan(0.6)
      expect(sign!.pos[1]).toBeGreaterThan(3)
    }
  })

  it('lights the court sign (221 COURT by default) over the court entrance', () => {
    const court = specs.find((s) => s.id === 'court')
    expect(court?.text).toBe('221 COURT')
    expect(court?.pos).toEqual(COURT_SIGN.pos)
    expect(court?.flicker).toBe(0)
  })

  it('never overlaps two signs (no text over text)', () => {
    // world-space box of each quad (signs are vertical and turned by a multiple of 90°)
    const box = (s: (typeof specs)[number]) => {
      const across = Math.abs(Math.sin(s.rotY)) > 0.5
      const hx = across ? 0.05 : s.size[0] / 2
      const hz = across ? s.size[0] / 2 : 0.05
      return { x0: s.pos[0] - hx, x1: s.pos[0] + hx, y0: s.pos[1] - s.size[1] / 2, y1: s.pos[1] + s.size[1] / 2, z0: s.pos[2] - hz, z1: s.pos[2] + hz }
    }
    for (const a of specs) for (const b of specs) {
      if (a === b) continue
      const p = box(a)
      const q = box(b)
      const hit = p.x0 < q.x1 && q.x0 < p.x1 && p.y0 < q.y1 && q.y0 < p.y1 && p.z0 < q.z1 && q.z0 < p.z1
      expect(hit, `${a.text} / ${b.text}`).toBe(false)
    }
  })

  it('only uses original names (no real brand)', () => {
    for (const s of specs) for (const brand of BRAND_BLOCKLIST) expect(s.text.toLowerCase()).not.toContain(brand)
  })
})

describe('atlasLayout', () => {
  it('packs every slot inside the atlas without overlap', () => {
    const slots = atlasLayout(specs.map((s) => s.pixels), 2048)
    expect(slots).toHaveLength(specs.length)
    for (const [i, a] of slots.entries()) {
      expect(a.x >= 0 && a.y >= 0 && a.x + a.w <= 2048 && a.y + a.h <= 2048, `slot ${i}`).toBe(true)
      for (const b of slots) {
        if (a === b) continue
        expect(a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h).toBe(false)
      }
    }
  })

  it('throws instead of silently dropping a slot when the atlas is full', () => {
    expect(() => atlasLayout([[3000, 10]], 2048)).toThrow()
  })
})

describe('fasciaLayout', () => {
  // a fake font: every glyph is 0.55 × the font size wide
  const measure = (text: string, size: number) => text.length * size * 0.55

  it('never lets the title run into the kicker (no text over text)', () => {
    for (const sign of specs.filter((s) => s.style === 'fascia')) {
      const [w, h] = sign.pixels
      const l = fasciaLayout(measure, measure, w, h, sign.text, sign.sub)
      const titleRight = l.titleX + measure(sign.text, l.titleSize)
      expect(titleRight, sign.id).toBeLessThanOrEqual(w - 10)
      if (sign.sub) expect(titleRight + 16, sign.id).toBeLessThanOrEqual(l.subX - measure(sign.sub.toUpperCase(), l.subSize))
    }
  })

  it('keeps the title as large as the height allows when there is room', () => {
    const l = fasciaLayout(measure, measure, 2000, 100, 'AB', 'cd')
    expect(l.titleSize).toBe(62)
  })
})

