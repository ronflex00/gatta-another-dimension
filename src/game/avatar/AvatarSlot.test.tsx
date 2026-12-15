import { act, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { AvatarSlot } from './AvatarSlot'

const deferred = <T,>() => {
  let resolve!: (v: T) => void
  let reject!: (e: unknown) => void
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej })
  return { promise, resolve, reject }
}

describe('AvatarSlot', () => {
  it('shows the fallback while the asset loads, then the loaded avatar', async () => {
    const d = deferred<string>()
    render(<AvatarSlot load={() => d.promise} fallback={<span>fallback</span>}>{(a) => <span>{a}</span>}</AvatarSlot>)
    expect(screen.getByText('fallback')).toBeInTheDocument()
    await act(async () => d.resolve('glb avatar'))
    expect(screen.getByText('glb avatar')).toBeInTheDocument()
    expect(screen.queryByText('fallback')).not.toBeInTheDocument()
  })

  it('keeps the fallback, without throwing, when the asset fails to load', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const d = deferred<string>()
    render(<AvatarSlot load={() => d.promise} fallback={<span>fallback</span>}>{(a) => <span>{a}</span>}</AvatarSlot>)
    await act(async () => d.reject(new Error('404')))
    expect(screen.getByText('fallback')).toBeInTheDocument()
    expect(warn).toHaveBeenCalled()
    warn.mockRestore()
  })
})
