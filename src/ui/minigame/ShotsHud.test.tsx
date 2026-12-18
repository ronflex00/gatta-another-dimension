import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { shotRuntime } from '../../game/minigame/runtime'
import { useShots } from '../../game/minigame/useShots'
import { useGameStore } from '../../store/useGameStore'
import { useSettings } from '../../store/useSettings'
import { ShotsHud } from './ShotsHud'

const dispatch = (a: Parameters<ReturnType<typeof useShots.getState>['dispatch']>[0]) => act(() => useShots.getState().dispatch(a))

beforeEach(() => {
  localStorage.clear()
  act(() => {
    useGameStore.getState().toIntro()
    useGameStore.getState().start()
    useGameStore.getState().setNearby('ball')
    useGameStore.getState().interact()
    useShots.getState().reset()
    useSettings.setState({ muted: false })
  })
})

describe('5 SHOTS HUD', () => {
  it('always shows how to leave, the score and the shots left', () => {
    render(<ShotsHud />)
    expect(screen.getByText(/échap pour quitter/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/score/i)).toHaveTextContent('0')
    expect(screen.getByLabelText(/tirs restants/i)).toHaveTextContent('5')
  })

  it('shows the gauge with its perfect zone once the intro is over', () => {
    render(<ShotsHud />)
    dispatch({ type: 'introDone' })
    expect(screen.getByRole('meter', { name: /puissance/i })).toBeInTheDocument()
    expect(screen.getByTestId('perfect-zone')).toBeInTheDocument()
  })

  it('charges on press and shoots on release (mouse or Space)', () => {
    render(<ShotsHud />)
    dispatch({ type: 'introDone' })
    fireEvent.pointerDown(window, { button: 0 })
    expect(useShots.getState().game.step).toBe('charging')
    expect(shotRuntime.chargeStart).toBeGreaterThanOrEqual(0)
    fireEvent.pointerUp(window, { button: 0 })
    expect(useShots.getState().game.step).toBe('flight')
  })

  it('pops the feedback after a shot', () => {
    render(<ShotsHud />)
    dispatch({ type: 'introDone' })
    dispatch({ type: 'charge' })
    dispatch({ type: 'release', gauge: 0.78 })
    dispatch({ type: 'resolve', made: true, swish: true, rim: false })
    expect(screen.getByRole('status')).toHaveTextContent(/swish/i)
    expect(screen.getByRole('status')).toHaveTextContent('+2')
    dispatch({ type: 'next' })
    dispatch({ type: 'charge' })
    dispatch({ type: 'release', gauge: 0.1 })
    dispatch({ type: 'resolve', made: false, swish: false, rim: false })
    expect(screen.getByRole('status')).toHaveTextContent(/raté/i)
  })

  it('ends on a result screen with the best score, replay and back to town', async () => {
    render(<ShotsHud />)
    dispatch({ type: 'introDone' })
    for (let i = 0; i < 5; i++) {
      dispatch({ type: 'charge' })
      dispatch({ type: 'release', gauge: 0.78 })
      dispatch({ type: 'resolve', made: i < 2, swish: true, rim: false })
      dispatch({ type: 'next' })
    }
    const dialog = screen.getByRole('dialog', { name: /résultat/i })
    expect(dialog).toHaveTextContent('4')
    expect(dialog).toHaveTextContent(/record/i)
    await userEvent.click(screen.getByRole('button', { name: /rejouer/i }))
    expect(useShots.getState().game.step).toBe('intro')
    expect(useShots.getState().game.best).toBe(4)
    for (let i = 0; i < 1; i++) dispatch({ type: 'introDone' })
    act(() => useShots.setState({ game: { ...useShots.getState().game, step: 'done' } }))
    await userEvent.click(screen.getByRole('button', { name: /retour en ville/i }))
    expect(useGameStore.getState().phase).toBe('explore')
  })

  it('the result uses the menu list: Rejouer focused, the arrows move to Retour en ville, Enter runs it', async () => {
    render(<ShotsHud />)
    dispatch({ type: 'introDone' })
    act(() => useShots.setState({ game: { ...useShots.getState().game, step: 'done' } }))
    const list = within(screen.getByRole('navigation', { name: /suite/i }))
    const [replay, town] = list.getAllByRole('button')
    expect(replay).toHaveAccessibleName(/rejouer/i)
    expect(replay).toHaveFocus()
    expect(replay).toHaveAttribute('aria-current', 'true')
    await userEvent.keyboard('{ArrowDown}')
    expect(town).toHaveFocus()
    await userEvent.keyboard('{Enter}')
    expect(useGameStore.getState().phase).toBe('explore')
  })

  it('toggles the sound', async () => {
    render(<ShotsHud />)
    await userEvent.click(screen.getByRole('button', { name: /son/i }))
    expect(useSettings.getState().muted).toBe(true)
  })
})
