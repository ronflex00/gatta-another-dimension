import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULTS, useSettings } from '../../store/useSettings'
import { OptionsDialog } from './OptionsDialog'

beforeEach(() => {
  localStorage.clear()
  useSettings.setState({ qualityMode: 'auto', autoLow: false, muted: false, reduceMotion: true, ...DEFAULTS })
})

describe('options dialog', () => {
  it('is a named modal with every setting as a labelled native control', () => {
    render(<OptionsDialog onClose={() => {}} />)
    expect(screen.getByRole('dialog', { name: /options/i })).toBeInTheDocument()
    expect(screen.getByRole('radiogroup', { name: /qualité/i })).toBeInTheDocument()
    for (const name of [/volume général/i, /effets sonores/i, /musique/i, /sensibilité/i]) expect(screen.getByRole('slider', { name })).toBeInTheDocument()
    for (const name of [/couper le son/i, /inverser/i, /réduire les animations/i]) expect(screen.getByRole('checkbox', { name })).toBeInTheDocument()
  })

  it('writes every change to the settings store', async () => {
    render(<OptionsDialog onClose={() => {}} />)
    await userEvent.click(screen.getByRole('radio', { name: /basse/i }))
    fireEvent.change(screen.getByRole('slider', { name: /volume général/i }), { target: { value: '40' } })
    fireEvent.change(screen.getByRole('slider', { name: /musique/i }), { target: { value: '25' } })
    fireEvent.change(screen.getByRole('slider', { name: /sensibilité/i }), { target: { value: '150' } })
    await userEvent.click(screen.getByRole('checkbox', { name: /inverser/i }))
    await userEvent.click(screen.getByRole('checkbox', { name: /couper le son/i }))
    const s = useSettings.getState()
    expect([s.qualityMode, s.masterVolume, s.musicVolume, s.sensitivity, s.invertY, s.muted]).toEqual(['low', 0.4, 0.25, 1.5, true, true])
  })

  it('reset restores the defaults; Escape and the back button close it without reaching the game keys', async () => {
    const onClose = vi.fn()
    const gameKeys = vi.fn()
    window.addEventListener('keydown', gameKeys)
    render(<OptionsDialog onClose={onClose} />)
    await userEvent.click(screen.getByRole('checkbox', { name: /inverser/i }))
    await userEvent.click(screen.getByRole('button', { name: /par défaut/i }))
    expect(useSettings.getState().invertY).toBe(false)
    await userEvent.keyboard('{Escape}')
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(gameKeys.mock.calls.some(([e]) => (e as KeyboardEvent).key === 'Escape')).toBe(false)
    await userEvent.click(screen.getByRole('button', { name: /retour/i }))
    expect(onClose).toHaveBeenCalledTimes(2)
    window.removeEventListener('keydown', gameKeys)
  })
})
