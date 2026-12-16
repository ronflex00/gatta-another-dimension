import { projects } from '../../data/portfolio'
import { POSTER } from './district'
import { TICKER, tickerText } from './personal'
import { POSTER_LINES } from './artCanvas'
import { journeyMural } from './senegal'
import { bladeLetterPx, fasciaLayout, signSpecs, SIGN_PX_PER_M } from './signs'
import { muralShapes, muralSpecs } from './streetArt'

/**
 * Every piece of text a player can read in the 3D district, with its letter height in metres.
 * Used by the tests to keep the branding sober (Phase 6): the owner's name at most once, few
 * readable signs, and the eight section signs as the most legible text in the city.
 */
export interface WorldText {
  where: string
  text: string
  kind: 'section' | 'section-kicker' | 'court' | 'shop' | 'mural' | 'poster' | 'ticker' | 'decal'
  /** Approximate letter (font) height in metres. */
  letter: number
}

/** Rough width of a condensed display face, the same estimate the sign tests use. */
const estimate = (text: string, px: number) => text.length * px * 0.55

export function worldTexts(): WorldText[] {
  const out: WorldText[] = []
  for (const s of signSpecs()) {
    const [w, h] = s.pixels
    if (s.style === 'fascia') {
      const l = fasciaLayout(estimate, estimate, w, h, s.text, s.sub)
      const kind = s.section ? 'section' : 'court'
      out.push({ where: s.id, text: s.text, kind, letter: l.titleSize / SIGN_PX_PER_M })
      if (s.sub) out.push({ where: s.id, text: s.sub.toUpperCase(), kind: kind === 'section' ? 'section-kicker' : 'court', letter: l.subSize / SIGN_PX_PER_M })
    } else if (!s.glyph) {
      out.push({ where: s.id, text: s.text, kind: 'shop', letter: bladeLetterPx(s) / SIGN_PX_PER_M })
    }
  }
  for (const m of muralSpecs()) {
    if ((m.art ?? 'auto') === 'auto') {
      for (const s of muralShapes(m)) if (s.kind === 'tag') out.push({ where: m.id, text: s.text, kind: 'mural', letter: s.size * m.size[1] })
    } else if (m.art === 'journey') {
      for (const t of journeyMural(m.size[0], m.size[1]).texts) out.push({ where: m.id, text: t.text, kind: 'mural', letter: t.h * m.size[1] })
    } else if (m.text) {
      out.push({ where: m.id, text: m.text, kind: 'decal', letter: m.size[1] * 0.8 })
    }
  }
  for (const line of POSTER_LINES) out.push({ where: 'poster', text: line.text, kind: 'poster', letter: line.h * POSTER.size[1] })
  out.push({ where: 'ticker', text: tickerText(projects.map((p) => p.title)), kind: 'ticker', letter: (50 / 64) * TICKER.size[1] })
  return out
}
