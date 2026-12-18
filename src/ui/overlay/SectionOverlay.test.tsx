import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { experiences } from '../../data/portfolio'
import { useGameStore } from '../../store/useGameStore'
import { useSettings } from '../../store/useSettings'
import { SectionOverlay } from './SectionOverlay'

describe('in-game section overlay', () => {
  beforeEach(() => {
    useSettings.getState().setReduceMotion(true)
    useGameStore.setState({ phase: 'overlay', overlay: 'experience', worldLoaded: true })
  })

  it('uses the recruiter screen grammar: kicker, a level-2 title naming the dialog, the content', () => {
    render(<SectionOverlay id="experience" />)
    const dialog = screen.getByRole('dialog', { name: 'Expériences' })
    expect(dialog).toHaveTextContent('En entreprise')
    expect(screen.getByRole('heading', { level: 2, name: 'Expériences' })).toBeInTheDocument()
    for (const x of experiences) expect(screen.getByRole('heading', { level: 3, name: x.company })).toBeInTheDocument()
  })

  it('a back button returns to the street', async () => {
    render(<SectionOverlay id="experience" />)
    await userEvent.click(screen.getByRole('button', { name: /retour en ville/i }))
    expect(useGameStore.getState().overlay).toBeNull()
    expect(useGameStore.getState().phase).toBe('explore')
  })
})
