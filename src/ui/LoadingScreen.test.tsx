import { act, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { READY_FRAMES, useLoading } from '../store/useLoading'
import { useSettings } from '../store/useSettings'
import { LoadingScreen } from './LoadingScreen'

beforeEach(() => {
  useLoading.setState(useLoading.getInitialState(), true)
})

describe('LoadingScreen', () => {
  it('shows the measured progress as a labelled progress bar, with the step under way', () => {
    render(<LoadingScreen />)
    const bar = screen.getByRole('progressbar', { name: /chargement du quartier/i })
    expect(bar).toHaveAttribute('aria-valuenow', '0')
    expect(screen.getByText(/code du quartier/i, { selector: 'span' })).toBeInTheDocument()
    act(() => useLoading.getState().report('code:a.js', 500, 1000))
    expect(bar).toHaveAttribute('aria-valuenow', '45')
    expect(screen.getByText('45 %')).toBeInTheDocument()
  })

  it('moves on to the avatar, the physics and the first images', () => {
    render(<LoadingScreen />)
    act(() => {
      useLoading.getState().report('code:a.js', 1000, 1000)
      useLoading.getState().report('avatar', 100, 400)
    })
    expect(screen.getByText(/avatar/i, { selector: 'span' })).toBeInTheDocument()
    act(() => useLoading.getState().settleAvatar())
    expect(screen.getByText(/physique/i, { selector: 'span' })).toBeInTheDocument()
    act(() => {
      useLoading.getState().setPhysics(true)
      for (let i = 0; i < READY_FRAMES - 1; i++) useLoading.getState().frame()
    })
    expect(screen.getByText(/premières images/i, { selector: 'span' })).toBeInTheDocument()
    expect(Number(screen.getByRole('progressbar').getAttribute('aria-valuenow'))).toBeLessThan(100)
  })

  it('announces each step to screen readers (a live status), not every percent', () => {
    render(<LoadingScreen />)
    const status = screen.getByRole('status')
    expect(status).toHaveTextContent(/chargement du quartier.*code du quartier/i)
    act(() => useLoading.getState().report('code:a.js', 500, 1000))
    expect(status).not.toHaveTextContent(/%/)
    act(() => useLoading.getState().report('code:a.js', 1000, 1000))
    expect(status).toHaveTextContent(/avatar/i)
  })

  it('follows the « Réduire les animations » option', () => {
    useSettings.setState({ reduceMotion: true })
    const { container } = render(<LoadingScreen />)
    expect(container.firstElementChild).toHaveAttribute('data-reduce-motion')
    useSettings.setState({ reduceMotion: false })
  })
})
