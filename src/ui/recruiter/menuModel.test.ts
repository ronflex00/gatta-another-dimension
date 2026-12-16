import { describe, expect, it } from 'vitest'
import { contact, education, projects, sections, skills } from '../../data/portfolio'
import { MENU, entryLayout, previewFor, ransomPicks, step, wheelSteps } from './menuModel'

describe('recruiter menu model', () => {
  it('lists the eight sections in the brief’s order', () => {
    expect(MENU.map((e) => e.title)).toEqual(['Présentation', 'Parcours', 'Formation', 'Projets', 'Expériences', 'Compétences', 'Loisirs', 'CV & Contact'])
    expect(new Set(MENU.map((e) => e.id))).toEqual(new Set(sections.map((s) => s.id)))
  })

  it('wraps around when moving past either end', () => {
    expect(step(0, -1)).toBe(7)
    expect(step(7, 1)).toBe(0)
    expect(step(3, 1)).toBe(4)
  })

  it('turns wheel deltas into whole steps, one notch per step', () => {
    expect(wheelSteps(0, 30)).toEqual({ steps: 0, rest: 30 })
    expect(wheelSteps(30, 40)).toEqual({ steps: 1, rest: 0 })
    expect(wheelSteps(0, -120)).toEqual({ steps: -1, rest: 0 })
    expect(wheelSteps(0, 400).steps).toBe(1) // a trackpad burst never skips several entries
  })

  it('previews each section with real data only (no invented content)', () => {
    const p = previewFor('projects')
    expect(p.facts[0]).toContain(String(projects.length))
    for (const title of projects.slice(0, 3).map((x) => x.title)) expect(p.facts.join(' ')).toContain(title)
    expect(previewFor('education').facts.join(' ')).toContain(education[0]!.school)
    expect(previewFor('skills').facts.join(' ')).toContain(skills[0]!.label)
    expect(previewFor('contact').facts.join(' ')).toContain(contact.email)
    for (const e of MENU) expect(previewFor(e.id).facts.length, e.id).toBeGreaterThan(0)
  })

  it('lays the list on a diagonal, each entry with its own small tilt and size', () => {
    const l = MENU.map((_, i) => entryLayout(i))
    for (let i = 1; i < l.length; i++) expect(l[i]!.x).toBeLessThan(l[i - 1]!.x) // drifts left going down
    expect(new Set(l.map((x) => x.rotate)).size).toBeGreaterThan(3)
    for (const x of l) {
      expect(Math.abs(x.rotate)).toBeLessThanOrEqual(5)
      expect(x.scale).toBeGreaterThan(0.85)
      expect(x.scale).toBeLessThan(1.12)
    }
  })

  it('picks one or two collage letters per word, never the first, always the same', () => {
    for (const w of ['PROJETS', 'COMPÉTENCES', 'CV & CONTACT', 'PARCOURS']) {
      const picks = ransomPicks(w)
      expect(picks.length).toBeGreaterThanOrEqual(1)
      expect(picks.length).toBeLessThanOrEqual(2)
      expect(picks).not.toContain(0)
      for (const i of picks) expect(w[i]).toMatch(/\p{L}/u)
      expect(ransomPicks(w)).toEqual(picks)
    }
  })
})
