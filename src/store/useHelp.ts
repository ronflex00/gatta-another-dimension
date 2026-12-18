import { create } from 'zustand'

/** Set once the controls help was dismissed in this browser. */
export const HELP_KEY = 'gatta.help.seen.v1'

function seen(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(HELP_KEY) === '1'
  } catch {
    return false
  }
}

interface HelpState {
  /** the controls card is shown in the street */
  open: boolean
  dismiss: () => void
  show: () => void
}

/** Read from storage: open on a first visit, closed once dismissed. */
export const createHelpState = () => ({ open: !seen() })

/** The controls help: shown on the first walk in the street, dismissable, reopened from the pause. */
export const useHelp = create<HelpState>((set) => ({
  ...createHelpState(),
  dismiss: () => {
    set({ open: false })
    try {
      localStorage.setItem(HELP_KEY, '1')
    } catch {
      // session only
    }
  },
  show: () => set({ open: true }),
}))
