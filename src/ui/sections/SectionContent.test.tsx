import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { contact, education, experiences, hobbies, identity, journey, projects, skills } from '../../data/portfolio'
import { SectionContent } from './SectionContent'

// The same content renders in recruiter mode and in the game's overlays: every fact must be there,
// in a structure a screen reader can walk (lists with names, headings per card, a fact sheet).

describe('section content', () => {
  it('about: a fact sheet (name, role, place, apprenticeship) and the pitch', () => {
    render(<SectionContent id="about" />)
    const sheet = screen.getByRole('list', { name: /fiche/i })
    for (const term of [/nom/i, /rôle/i, /lieu/i, /alternance/i]) expect(within(sheet).getByText(term)).toBeInTheDocument()
    expect(within(sheet).getByText(identity.name)).toBeInTheDocument()
    expect(screen.getByText(identity.pitch)).toBeInTheDocument()
  })

  it('journey: an ordered list of numbered steps', () => {
    render(<SectionContent id="journey" />)
    const steps = within(screen.getByRole('list', { name: /étapes/i })).getAllByRole('listitem')
    expect(steps).toHaveLength(journey.length)
    journey.forEach((s, i) => {
      expect(within(steps[i]!).getByRole('heading', { level: 3, name: s.title })).toBeInTheDocument()
      expect(steps[i]).toHaveTextContent(String(i + 1).padStart(2, '0'))
    })
  })

  it('experience and education: one card per entry, with its heading', () => {
    const { unmount } = render(<SectionContent id="experience" />)
    for (const x of experiences) expect(screen.getByRole('heading', { level: 3, name: x.company })).toBeInTheDocument()
    expect(screen.getByText(/visuels non publiés/i)).toBeInTheDocument()
    unmount()
    render(<SectionContent id="education" />)
    for (const e of education) expect(screen.getByRole('heading', { level: 3, name: e.school })).toBeInTheDocument()
  })

  it('skills: one named list per group, every item in it', () => {
    render(<SectionContent id="skills" />)
    for (const g of skills) {
      const list = screen.getByRole('list', { name: g.label })
      expect(within(list).getAllByRole('listitem').map((li) => li.textContent)).toEqual(g.items)
    }
  })

  it('hobbies and projects: every entry', () => {
    const { unmount } = render(<SectionContent id="hobbies" />)
    for (const h of hobbies) expect(screen.getByText(h.label)).toBeInTheDocument()
    unmount()
    render(<SectionContent id="projects" />)
    for (const p of projects) expect(screen.getByRole('heading', { level: 3, name: p.title })).toBeInTheDocument()
  })

  it('contact: named actions for e-mail, GitHub and LinkedIn, and the CV state', () => {
    render(<SectionContent id="contact" />)
    expect(screen.getByRole('link', { name: /e-mail/i })).toHaveAttribute('href', `mailto:${contact.email}`)
    expect(screen.getByRole('link', { name: /github/i })).toHaveAttribute('href', contact.github)
    expect(screen.getByRole('link', { name: /linkedin/i })).toHaveAttribute('href', contact.linkedin)
    if (!contact.cvPdf) expect(screen.getByText(/cv pdf bientôt/i)).toBeInTheDocument()
  })
})
