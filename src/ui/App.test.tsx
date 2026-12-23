import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App'
import { useGameStore } from '../store/useGameStore'
import { useHelp } from '../store/useHelp'
import { READY_FRAMES, useLoading } from '../store/useLoading'
import type { DeviceEnv } from '../lib/device'

// WebGL is not available in jsdom: the 3D world is replaced by a marker (unavoidable mock). Like the real
// world, it reports itself drawn once mounted, unless a test holds it back.
const world = vi.hoisted(() => ({ ready: true, fails: false }))
vi.mock('../game/Game', async () => {
  const { useEffect } = await import('react')
  const { READY_FRAMES, useLoading } = await import('../store/useLoading')
  return {
    default: function World() {
      // a world that cannot start (code download or WebGL failure) throws while rendering
      if (world.fails) throw new Error('world failed')
      useEffect(() => {
        if (world.ready) useLoading.setState({ physics: true, avatarSettled: true, frames: READY_FRAMES })
      }, [])
      return <div data-testid="world" />
    },
  }
})

const desktop: DeviceEnv = { search: '', coarsePointer: false, minSide: 900, webgl2: true }
const phone: DeviceEnv = { search: '', coarsePointer: true, minSide: 390, webgl2: true }

beforeEach(() => {
  act(() => useGameStore.getState().toIntro())
  // a returning visitor: the first-visit controls card is tested on its own (and below)
  useHelp.setState({ open: false })
  useLoading.setState(useLoading.getInitialState(), true)
  world.ready = true
  world.fails = false
})

describe('intro', () => {
  it('offers exploring the district and recruiter mode', () => {
    render(<App env={desktop} />)
    expect(screen.getByRole('heading', { name: /gatta/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /explorer/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /mode recruteur/i })).toBeInTheDocument()
  })

  it('loads the 3D world when exploring', async () => {
    render(<App env={desktop} />)
    await userEvent.click(screen.getByRole('button', { name: /explorer/i }))
    expect(await screen.findByTestId('world')).toBeInTheDocument()
  })

  it('keeps the loading screen up, without the HUD, until the world is drawn', async () => {
    world.ready = false
    useHelp.setState({ open: true })
    render(<App env={desktop} />)
    await userEvent.click(screen.getByRole('button', { name: /explorer/i }))
    expect(await screen.findByTestId('world')).toBeInTheDocument()
    expect(screen.getByRole('progressbar', { name: /chargement du quartier/i })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: /commandes/i })).not.toBeInTheDocument()
    act(() => useLoading.setState({ physics: true, avatarSettled: true, frames: READY_FRAMES }))
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument()
    expect(screen.getByRole('region', { name: /commandes/i })).toBeInTheDocument()
  })
})

describe('when the 3D world cannot start', () => {
  const quiet = () => vi.spyOn(console, 'error').mockImplementation(() => {})

  it('says so instead of a blank page, and « Réessayer » loads it again', async () => {
    const log = quiet()
    world.fails = true
    render(<App env={desktop} />)
    await userEvent.click(screen.getByRole('button', { name: /explorer/i }))
    const alert = await screen.findByRole('alertdialog', { name: /quartier 3d/i })
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument()
    expect(within(alert).getByRole('button', { name: /réessayer/i })).toHaveFocus()
    world.fails = false // the connection came back
    await userEvent.click(within(alert).getByRole('button', { name: /réessayer/i }))
    expect(await screen.findByTestId('world')).toBeInTheDocument()
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    log.mockRestore()
  })

  it('offers recruiter mode, which works without the world', async () => {
    const log = quiet()
    world.fails = true
    render(<App env={desktop} />)
    await userEvent.click(screen.getByRole('button', { name: /explorer/i }))
    const alert = await screen.findByRole('alertdialog', { name: /quartier 3d/i })
    await userEvent.click(within(alert).getByRole('button', { name: /mode recruteur/i }))
    expect(useGameStore.getState().phase).toBe('recruiter')
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: /sections/i })).toBeInTheDocument()
    log.mockRestore()
  })
})

describe('recruiter mode', () => {
  it('gives direct access to every key section without loading the world', async () => {
    render(<App env={desktop} />)
    await userEvent.click(screen.getByRole('button', { name: /mode recruteur/i }))
    const nav = screen.getByRole('navigation', { name: /sections/i })
    for (const label of ['Présentation', 'Projets', 'Expériences', 'Compétences', 'CV & Contact']) {
      expect(within(nav).getByRole('button', { name: label })).toBeInTheDocument()
    }
    expect(screen.queryByTestId('world')).not.toBeInTheDocument()
  })

  it('shows a section when its nav entry is chosen, with drafts flagged', async () => {
    render(<App env={desktop} />)
    await userEvent.click(screen.getByRole('button', { name: /mode recruteur/i }))
    await userEvent.click(screen.getByRole('button', { name: 'Projets' }))
    // the section screen arrives behind a ~180 ms wipe
    expect(await screen.findByRole('heading', { name: 'RONFLEX' })).toBeInTheDocument()
    expect(screen.getAllByText(/à confirmer/i).length).toBeGreaterThan(0)
  })

  it('opens directly from ?mode=recruteur', () => {
    render(<App env={{ ...desktop, search: '?mode=recruteur' }} />)
    expect(screen.getByRole('navigation', { name: /sections/i })).toBeInTheDocument()
  })
})

describe('in the world', () => {
  it('shows the controls help on a first visit, and E there still means interact', async () => {
    useHelp.setState({ open: true })
    render(<App env={desktop} />)
    act(() => useGameStore.getState().start())
    expect(await screen.findByRole('region', { name: /commandes/i })).toBeInTheDocument()
    await userEvent.keyboard('{Enter}')
    expect(screen.queryByRole('region', { name: /commandes/i })).not.toBeInTheDocument()
  })

  it('shows the interaction prompt for the nearby landmark', async () => {
    render(<App env={desktop} />)
    act(() => {
      useGameStore.getState().start()
      useGameStore.getState().setNearby('skills')
    })
    expect(await screen.findByText(/compétences/i)).toBeInTheDocument()
    expect(screen.getByText('E')).toBeInTheDocument()
  })

  it('E opens the nearby section, Escape closes it', async () => {
    render(<App env={desktop} />)
    act(() => {
      useGameStore.getState().start()
      useGameStore.getState().setNearby('projects')
    })
    await userEvent.keyboard('e')
    expect(await screen.findByRole('dialog', { name: /projets/i })).toBeInTheDocument()
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(useGameStore.getState().phase).toBe('explore'))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('Escape pauses and resumes', async () => {
    render(<App env={desktop} />)
    act(() => useGameStore.getState().start())
    await userEvent.keyboard('{Escape}')
    expect(await screen.findByRole('dialog', { name: /pause/i })).toBeInTheDocument()
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(useGameStore.getState().phase).toBe('explore'))
  })
})

describe('phone fallback', () => {
  it('explains the 3D is for desktop and still shows the content', () => {
    render(<App env={phone} />)
    expect(screen.getByText(/version 3d/i)).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: /sections/i })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /explorer/i })).not.toBeInTheDocument()
  })
})
