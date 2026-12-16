import { describe, expect, it } from 'vitest'
import { identity, sections } from '../../data/portfolio'
import { COURT_NAMES, COURT_SIGN } from './courtLot'
import { muralShapes, muralSpecs } from './streetArt'
import { MAX_TEXT_BLADES, signSpecs } from './signs'
import { worldTexts } from './worldText'

const texts = worldTexts()
const name = new RegExp(identity.shortName, 'i')

describe('text in the 3D district (Phase 6 branding)', () => {
  it('shows the owner’s name at most once in the world: the signature on the « Recherche alternance » poster', () => {
    const named = texts.filter((t) => name.test(t.text))
    expect(named.map((t) => t.where)).toEqual(['poster'])
  })

  it('keeps the DAKAR → BORDEAUX mural and the « Recherche alternance » poster', () => {
    const words = texts.map((t) => t.text)
    expect(words).toEqual(expect.arrayContaining(['DAKAR', 'BORDEAUX', 'RECHERCHE', 'ALTERNANCE']))
  })

  it('names the court « 221 COURT » or « STREETBALL », without the owner’s name', () => {
    expect(Object.values(COURT_NAMES)).toContain(COURT_SIGN.text)
    for (const n of Object.values(COURT_NAMES)) expect(n).not.toMatch(name)
  })

  it('paints the seeded murals without words (shapes and abstract characters only)', () => {
    for (const m of muralSpecs().filter((x) => (x.art ?? 'auto') === 'auto')) {
      expect(muralShapes(m).some((s) => s.kind === 'tag'), m.id).toBe(false)
    }
    expect(muralSpecs().some((m) => m.art === ('tag' as never))).toBe(false)
  })

  it('keeps words on a few shop blades only; the others show a neon pictogram', () => {
    const blades = signSpecs().filter((s) => s.style === 'blade')
    const worded = blades.filter((s) => !s.glyph)
    expect(worded.length).toBeLessThanOrEqual(MAX_TEXT_BLADES)
    expect(blades.length - worded.length).toBeGreaterThan(worded.length)
    // a shop blade never sits on a section landmark, where it would compete with the section sign
    for (const s of worded) expect(s.id.replace('blade-', ''), s.id).not.toBeOneOf(sections.map((x) => x.id))
  })

  it('makes the 8 section signs the most legible text in the city', () => {
    const section = texts.filter((t) => t.kind === 'section')
    expect(section).toHaveLength(8)
    const smallest = Math.min(...section.map((t) => t.letter))
    for (const t of texts.filter((x) => x.kind !== 'section')) {
      expect(t.letter, `${t.where}: ${t.text}`).toBeLessThanOrEqual(smallest)
    }
  })

  it('keeps the readable text sparse', () => {
    expect(texts.length).toBeLessThanOrEqual(36)
  })
})
