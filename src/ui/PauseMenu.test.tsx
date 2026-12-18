import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { useGameStore } from '../store/useGameStore'
import { useHelp } from '../store/useHelp'
import { PauseMenu } from './PauseMenu'

const entries = () => within(screen.getByRole('navigation', { name: /pause/i })).getAllByRole('button')

describe('pause menu', () => {
  beforeEach(() => useGameStore.setState({ phase: 'paused', worldLoaded: true, overlay: null }))

  it('lists the entries in the recruiter menu style, the first one selected and focused', () => {
    render(<PauseMenu />)
    expect(screen.getByRole('dialog', { name: /pause/i })).toBeInTheDocument()
    const names = entries().map((b) => b.textContent?.replace(/^\d+/, ''))
    expect(names).toEqual(['Reprendre', 'Options', 'Aide aux commandes', 'Mode recruteur', 'Accueil'])
    expect(entries()[0]).toHaveFocus()
    expect(entries()[0]).toHaveAttribute('aria-current', 'true')
  })

  it('moves the selection with the arrows, wrapping at both ends', async () => {
    render(<PauseMenu />)
    await userEvent.keyboard('{ArrowDown}')
    expect(entries()[1]).toHaveFocus()
    expect(entries()[1]).toHaveAttribute('aria-current', 'true')
    expect(entries()[0]).not.toHaveAttribute('aria-current')
    await userEvent.keyboard('{ArrowUp}{ArrowUp}')
    expect(entries()[4]).toHaveFocus()
  })

  it('Enter opens the selected entry', async () => {
    render(<PauseMenu />)
    await userEvent.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}{Enter}')
    expect(useGameStore.getState().phase).toBe('recruiter')
  })

  it('Options opens the options over the pause; Escape there closes them and the game stays paused', async () => {
    render(<PauseMenu />)
    await userEvent.keyboard('{ArrowDown}{Enter}')
    expect(screen.getByRole('dialog', { name: /options/i })).toBeInTheDocument()
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('dialog', { name: /options/i })).not.toBeInTheDocument()
    expect(useGameStore.getState().phase).toBe('paused')
    expect(entries()[1]).toHaveFocus()
  })

  it('Aide aux commandes resumes the game with the controls help shown again', async () => {
    useHelp.setState({ open: false })
    render(<PauseMenu />)
    await userEvent.keyboard('{ArrowDown}{ArrowDown}{Enter}')
    expect(useGameStore.getState().phase).toBe('explore')
    expect(useHelp.getState().open).toBe(true)
  })

  it('shows the controls as a named list', () => {
    render(<PauseMenu />)
    const keys = within(screen.getByRole('list', { name: /commandes/i })).getAllByRole('listitem')
    expect(keys.map((k) => k.textContent).join(' ')).toMatch(/courir/i)
    expect(keys.length).toBeGreaterThanOrEqual(5)
  })
})
