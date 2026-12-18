import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { contact, projects } from '../../data/portfolio'
import { useSettings } from '../../store/useSettings'
import { MENU } from './menuModel'
import { RecruiterMenu } from './RecruiterMenu'

const nav = () => screen.getByRole('navigation', { name: /sections/i })
const entry = (name: string) => within(nav()).getByRole('button', { name })

// Most tests use the « réduire les animations » setting: screens swap at once, so they can check
// focus synchronously. One test below keeps the animations and waits for the real wipe.
beforeEach(() => useSettings.getState().setReduceMotion(true))
afterEach(() => useSettings.getState().setReduceMotion(false))

describe('recruiter main menu', () => {
  it('lists the eight sections as plain buttons, the first one selected and focused', () => {
    render(<RecruiterMenu />)
    const buttons = within(nav()).getAllByRole('button')
    expect(buttons.map((b) => b.textContent?.replace(/^\d+/, ''))).toEqual(MENU.map((m) => m.title))
    expect(buttons[0]).toHaveAttribute('aria-current', 'true')
    expect(buttons[0]).toHaveFocus()
  })

  it('moves the selection with the arrows, wrapping at both ends', async () => {
    render(<RecruiterMenu />)
    await userEvent.keyboard('{ArrowDown}')
    expect(entry('Parcours')).toHaveFocus()
    expect(entry('Parcours')).toHaveAttribute('aria-current', 'true')
    expect(entry('Présentation')).not.toHaveAttribute('aria-current')
    await userEvent.keyboard('{ArrowUp}{ArrowUp}')
    expect(entry('CV & Contact')).toHaveFocus()
  })

  it('describes the selected entry with its preview', async () => {
    render(<RecruiterMenu />)
    await userEvent.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}')
    expect(entry('Projets')).toHaveAccessibleDescription(new RegExp(`${projects.length} projets`))
  })

  it('opens the selected section with Enter and moves focus to its title', async () => {
    render(<RecruiterMenu />)
    await userEvent.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}{Enter}')
    const title = screen.getByRole('heading', { level: 2, name: 'Projets' })
    expect(title).toHaveFocus()
    expect(screen.queryByRole('navigation', { name: /sections/i })).not.toBeInTheDocument()
  })

  it('Escape goes back to the menu with focus on the entry that was opened', async () => {
    render(<RecruiterMenu />)
    await userEvent.click(entry('Expériences'))
    expect(screen.getByRole('heading', { level: 2, name: 'Expériences' })).toBeInTheDocument()
    await userEvent.keyboard('{Escape}')
    expect(entry('Expériences')).toHaveFocus()
    expect(entry('Expériences')).toHaveAttribute('aria-current', 'true')
  })

  it('a right click on a section screen also goes back', async () => {
    render(<RecruiterMenu />)
    await userEvent.click(entry('Formation'))
    fireEvent.contextMenu(screen.getByRole('heading', { level: 2, name: 'Formation' }))
    expect(entry('Formation')).toHaveFocus()
  })

  it('reaches every section in at most two actions (number key, or click)', async () => {
    render(<RecruiterMenu />)
    for (const [i, m] of MENU.entries()) {
      await userEvent.keyboard(String(i + 1))
      expect(screen.getByRole('heading', { level: 2, name: m.title })).toBeInTheDocument()
      await userEvent.keyboard('{Escape}')
    }
  })

  it('keeps the CV and the contact links on every screen', async () => {
    render(<RecruiterMenu />)
    const check = () => {
      const dock = screen.getByRole('complementary', { name: /cv et contact/i })
      expect(within(dock).getByRole('link', { name: /e-mail/i })).toHaveAttribute('href', `mailto:${contact.email}`)
      expect(within(dock).getByRole('link', { name: /linkedin/i })).toHaveAttribute('href', contact.linkedin)
      expect(within(dock).getByRole('link', { name: /github/i })).toHaveAttribute('href', contact.github)
      if (contact.cvPdf === null) {
        expect(within(dock).getByRole('button', { name: /télécharger le cv/i })).toHaveAttribute('aria-disabled', 'true')
      }
    }
    check()
    await userEvent.click(entry('Projets'))
    check()
  })

  it('offers 3D exploration and a way out, except on the phone page', () => {
    const { unmount } = render(<RecruiterMenu />)
    expect(screen.getByRole('button', { name: /explorer en 3d/i })).toBeInTheDocument()
    unmount()
    render(<RecruiterMenu fallback />)
    expect(screen.queryByRole('button', { name: /explorer/i })).not.toBeInTheDocument()
  })
})

describe('with animations on', () => {
  it('opens the section behind the diagonal wipe, then goes back', async () => {
    useSettings.getState().setReduceMotion(false)
    render(<RecruiterMenu />)
    await userEvent.click(entry('Projets'))
    expect(await screen.findByRole('heading', { level: 2, name: 'Projets' })).toHaveFocus()
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(entry('Projets')).toHaveFocus())
  })

  it('Escape during the opening wipe cancels it: back on the menu, nothing stacked', async () => {
    useSettings.getState().setReduceMotion(false)
    render(<RecruiterMenu />)
    await userEvent.keyboard('4')
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(entry('Projets')).toHaveFocus(), { timeout: 1500 })
    await new Promise((r) => setTimeout(r, 500))
    expect(screen.queryByRole('heading', { level: 2 })).not.toBeInTheDocument()
    expect(entry('Projets')).toHaveFocus()
  })
})

describe('projects screen', () => {
  it('shows every project in full, drafts flagged', async () => {
    render(<RecruiterMenu />)
    await userEvent.click(entry('Projets'))
    for (const p of projects) expect(screen.getByRole('heading', { level: 3, name: p.title })).toBeInTheDocument()
    expect(screen.getAllByText(/à confirmer/i).length).toBeGreaterThan(0)
  })

  it('moves between cards with the arrows (one card in the tab order at a time)', async () => {
    render(<RecruiterMenu />)
    await userEvent.click(entry('Projets'))
    const cards = within(screen.getByRole('list', { name: /projets/i })).getAllByRole('article')
    expect(cards).toHaveLength(projects.length)
    await userEvent.keyboard('{ArrowRight}')
    expect(cards[0]).toHaveFocus()
    await userEvent.keyboard('{ArrowRight}')
    expect(cards[1]).toHaveFocus()
    expect(cards.filter((c) => c.tabIndex === 0)).toEqual([cards[1]])
    await userEvent.keyboard('{ArrowLeft}{ArrowLeft}')
    expect(cards[0]).toHaveFocus()
  })
})

describe('recruiter options', () => {
  it('the top bar opens the options dialog', async () => {
    render(<RecruiterMenu />)
    await userEvent.click(screen.getByRole('button', { name: /^options$/i }))
    expect(screen.getByRole('dialog', { name: /options/i })).toBeInTheDocument()
  })
})
