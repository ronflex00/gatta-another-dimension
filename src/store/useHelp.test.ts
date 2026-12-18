import { beforeEach, describe, expect, it } from 'vitest'
import { HELP_KEY, createHelpState, useHelp } from './useHelp'

describe('controls help store', () => {
  beforeEach(() => localStorage.clear())

  it('opens on a first visit and stays closed once it was dismissed', () => {
    expect(createHelpState().open).toBe(true)
    localStorage.setItem(HELP_KEY, '1')
    expect(createHelpState().open).toBe(false)
  })

  it('dismissing closes it and remembers it in this browser', () => {
    useHelp.setState({ open: true })
    useHelp.getState().dismiss()
    expect(useHelp.getState().open).toBe(false)
    expect(localStorage.getItem(HELP_KEY)).toBe('1')
  })

  it('can be opened again on request', () => {
    useHelp.setState({ open: false })
    useHelp.getState().show()
    expect(useHelp.getState().open).toBe(true)
  })

  it('still works when storage is refused', () => {
    const get = Storage.prototype.getItem
    Storage.prototype.getItem = () => { throw new Error('denied') }
    try {
      expect(createHelpState().open).toBe(true)
    } finally {
      Storage.prototype.getItem = get
    }
  })
})
