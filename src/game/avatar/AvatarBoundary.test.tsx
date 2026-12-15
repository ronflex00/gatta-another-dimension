import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { AvatarBoundary } from './AvatarBoundary'

function Broken(): never {
  throw new Error('GLB missing')
}

describe('AvatarBoundary', () => {
  it('renders its children when they load', () => {
    render(<AvatarBoundary fallback={<span>fallback</span>}><span>avatar</span></AvatarBoundary>)
    expect(screen.getByText('avatar')).toBeInTheDocument()
  })

  it('shows the fallback avatar when the GLB avatar throws', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    render(<AvatarBoundary fallback={<span>fallback</span>}><Broken /></AvatarBoundary>)
    expect(screen.getByText('fallback')).toBeInTheDocument()
    expect(warn).toHaveBeenCalled()
    spy.mockRestore()
    warn.mockRestore()
  })
})
