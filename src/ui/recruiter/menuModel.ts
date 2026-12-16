import {
  contact, education, experiences, hobbies, identity, journey, projects, sectionById, skills, type SectionId,
} from '../../data/portfolio'

/** Recruiter-mode menu entries, in the brief's order. */
const ORDER: readonly SectionId[] = ['about', 'journey', 'education', 'projects', 'experience', 'skills', 'hobbies', 'contact']

export interface MenuEntry {
  id: SectionId
  title: string
  kicker: string
}

export const MENU: readonly MenuEntry[] = ORDER.map((id) => {
  const s = sectionById(id)
  return { id, title: s.title, kicker: s.kicker }
})

/** Index after moving `delta` entries, wrapping at both ends. */
export function step(index: number, delta: number, count = MENU.length): number {
  return (((index + delta) % count) + count) % count
}

/** One wheel notch (or ~60 px of trackpad scroll) moves one entry; bursts never skip several. */
const NOTCH = 60
export function wheelSteps(acc: number, deltaY: number): { steps: number; rest: number } {
  const total = acc + deltaY
  if (Math.abs(total) < NOTCH) return { steps: 0, rest: total }
  return { steps: Math.sign(total), rest: 0 }
}

export interface Preview {
  /** Short lines shown next to the selected entry: real data only. */
  facts: string[]
}

export function previewFor(id: SectionId): Preview {
  switch (id) {
    case 'about':
      return { facts: [identity.role, identity.location, 'Recherche une alternance'] }
    case 'journey':
      return { facts: journey.map((j) => j.title) }
    case 'education':
      return { facts: education.map((e) => `${e.school} · ${e.period}`) }
    case 'projects':
      return { facts: [`${projects.length} projets`, ...projects.slice(0, 3).map((p) => p.title)] }
    case 'experience':
      return { facts: experiences.map((x) => `${x.company} · ${x.role}`) }
    case 'skills':
      return { facts: [skills.map((g) => g.label).join(' · ')] }
    case 'hobbies':
      return { facts: [hobbies.map((h) => h.label).join(' · ')] }
    case 'contact':
      return { facts: [contact.email, 'LinkedIn · GitHub', contact.cvPdf ? 'CV PDF à télécharger' : 'CV PDF bientôt disponible'] }
  }
}

export interface EntryLayout {
  /** Horizontal offset in em: the list runs on a diagonal, drifting left going down. */
  x: number
  /** Own tilt in degrees and size factor: no two neighbours alike. */
  rotate: number
  scale: number
}

const TILTS = [-3, 1.5, -1.5, 2.5, -2.5, 1, -2, 2]
const SCALES = [1.04, 0.94, 1.0, 1.08, 0.92, 1.02, 0.96, 1.06]

export function entryLayout(i: number): EntryLayout {
  return { x: 2.2 - i * 0.55, rotate: TILTS[i % TILTS.length]!, scale: SCALES[i % SCALES.length]! }
}

/** Letters drawn as collage blocks in a big title: 1 or 2, never the first, stable per word. */
export function ransomPicks(word: string): number[] {
  let h = 2166136261
  for (const ch of word) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0
  const letters = [...word].map((c, i) => (i > 0 && /\p{L}/u.test(c) ? i : -1)).filter((i) => i >= 0)
  if (letters.length === 0) return []
  const first = letters[h % letters.length]!
  const out = [first]
  if (letters.length > 5) {
    const second = letters[(h >>> 8) % letters.length]!
    if (Math.abs(second - first) > 1) out.push(second)
  }
  return out.sort((a, b) => a - b)
}
