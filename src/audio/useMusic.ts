import { useEffect } from 'react'
import { useGameStore } from '../store/useGameStore'
import { getBus } from './bus'
import { musicLevel, musicLink, startMusic } from './music'

/**
 * The street groove, started on the visitor's first click or key press (browsers only let audio start
 * after a gesture), then left running: its level follows the app (street, court, menus, silent on the
 * title and the recruiter page, and in a hidden tab).
 */
export function useMusic(enabled: boolean): void {
  useEffect(() => {
    if (!enabled) return
    let music: { stop: () => void } | null = null
    const start = () => {
      if (music) return
      const bus = getBus()
      if (!bus) return
      music = startMusic(bus.ctx, bus.music, {
        level: () => musicLevel(useGameStore.getState().phase, document.hidden),
        court: () => musicLink.court,
      })
      window.removeEventListener('pointerdown', start, true)
      window.removeEventListener('keydown', start, true)
    }
    window.addEventListener('pointerdown', start, true)
    window.addEventListener('keydown', start, true)
    return () => {
      window.removeEventListener('pointerdown', start, true)
      window.removeEventListener('keydown', start, true)
      music?.stop()
    }
  }, [enabled])
}
