import { useEffect } from 'react'
import { INTERACT_CODE, MOVE_BINDINGS, PAUSE_CODE, pressedKeys } from '../game/input/keymap'
import { useGameStore } from '../store/useGameStore'
import { useSettings } from '../store/useSettings'
import { releasePointerLock } from './pointerLock'

const MUTE_CODE = 'KeyM'

const isTyping = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))

/** Movement keys feed pressedKeys; E, Escape and M (mute) drive the app flow. Overlays handle their own Escape. */
export function useGlobalKeys(enabled: boolean): void {
  useEffect(() => {
    if (!enabled) return
    const down = (e: KeyboardEvent) => {
      if (isTyping(e.target)) return
      const store = useGameStore.getState()
      if (MOVE_BINDINGS[e.code]) {
        pressedKeys.add(e.code)
        if (store.phase === 'explore') e.preventDefault()
        return
      }
      if (e.repeat) return
      if (e.code === INTERACT_CODE && store.phase === 'explore' && store.nearby) {
        store.interact()
        // overlays and the mini-game use the cursor (aim): free the pointer
        const next = useGameStore.getState().phase
        if (next === 'overlay' || next === 'minigame') releasePointerLock()
      } else if (e.code === PAUSE_CODE) {
        if (store.phase === 'explore') store.pause()
        else if (store.phase === 'paused') store.resume()
        else if (store.phase === 'minigame') store.exitMinigame()
      } else if (e.code === MUTE_CODE && store.phase !== 'intro') {
        useSettings.getState().toggleMute()
      }
    }
    const up = (e: KeyboardEvent) => pressedKeys.delete(e.code)
    const clear = () => pressedKeys.clear()
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', clear)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', clear)
      clear()
    }
  }, [enabled])
}
