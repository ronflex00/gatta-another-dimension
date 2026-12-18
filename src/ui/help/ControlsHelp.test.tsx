import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { HELP_KEY, useHelp } from '../../store/useHelp'
import { ControlsHelp } from './ControlsHelp'

describe('controls help card', () => {
  beforeEach(() => {
    localStorage.clear()
    useHelp.setState({ open: true })
  })

  it('shows the controls as a named list, with how to open a section', () => {
    render(<ControlsHelp />)
    const card = screen.getByRole('region', { name: /commandes/i })
    const keys = within(card).getAllByRole('listitem').map((k) => k.textContent).join(' ')
    expect(keys).toMatch(/se déplacer/i)
    expect(keys).toMatch(/courir/i)
    expect(keys).toMatch(/interagir/i)
    expect(card).toHaveTextContent(/bâtiment/i)
  })

  it('closes with its button and remembers it', async () => {
    render(<ControlsHelp />)
    await userEvent.click(screen.getByRole('button', { name: /c.est parti/i }))
    expect(screen.queryByRole('region', { name: /commandes/i })).not.toBeInTheDocument()
    expect(localStorage.getItem(HELP_KEY)).toBe('1')
  })

  it('closes with Enter, without taking the focus from the world', async () => {
    render(<ControlsHelp />)
    expect(screen.getByRole('button', { name: /c.est parti/i })).not.toHaveFocus()
    await userEvent.keyboard('{Enter}')
    expect(useHelp.getState().open).toBe(false)
  })

  it('renders nothing once dismissed', () => {
    useHelp.setState({ open: false })
    const { container } = render(<ControlsHelp />)
    expect(container).toBeEmptyDOMElement()
  })
})
