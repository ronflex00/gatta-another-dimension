import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useRef } from 'react'
import { describe, expect, it } from 'vitest'
import { useFocusTrap } from './useFocusTrap'

/** A menu with a roving tabindex (one entry reachable by Tab, the others at -1), then a close button. */
function Menu() {
  const ref = useRef<HTMLDivElement>(null)
  useFocusTrap(ref)
  return (
    <div ref={ref} role="dialog" aria-label="menu">
      <button type="button" tabIndex={0}>Reprendre</button>
      <button type="button" tabIndex={-1}>Options</button>
      <button type="button" tabIndex={-1}>Accueil</button>
      <button type="button">Fermer</button>
      <button type="button" tabIndex={-1}>Plus</button>
    </div>
  )
}

describe('useFocusTrap', () => {
  it('keeps Tab inside, skipping entries a roving tabindex took out of the Tab order', async () => {
    render(<><button type="button">dehors</button><Menu /></>)
    expect(screen.getByRole('button', { name: 'Reprendre' })).toHaveFocus()
    await userEvent.tab()
    expect(screen.getByRole('button', { name: 'Fermer' })).toHaveFocus()
    await userEvent.tab()
    expect(screen.getByRole('button', { name: 'Reprendre' })).toHaveFocus()
    await userEvent.tab({ shift: true })
    expect(screen.getByRole('button', { name: 'Fermer' })).toHaveFocus()
  })
})
