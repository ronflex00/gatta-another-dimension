import { useThree } from '@react-three/fiber'
import { useEffect } from 'react'
import { useGameStore } from '../../store/useGameStore'
import { useSettings } from '../../store/useSettings'
import { applyLook, applyZoom, orbit } from './orbit'

/**
 * Click the canvas to lock the pointer; mouse moves orbit the camera. Without pointer lock,
 * dragging with the left button also orbits. The wheel zooms within bounds. Losing the lock
 * while exploring (browser Escape) pauses the game.
 */
export function useMouseLook(): void {
  const canvas = useThree((s) => s.gl.domElement)

  useEffect(() => {
    canvas.dataset.world = ''
    const playing = () => useGameStore.getState().phase === 'explore'
    const onClick = () => {
      if (playing() && document.pointerLockElement !== canvas) {
        try {
          void canvas.requestPointerLock?.()
        } catch {
          /* refused: drag-to-look remains */
        }
      }
    }
    const onMove = (e: MouseEvent) => {
      if (!playing()) return
      const locked = document.pointerLockElement === canvas
      if (!locked && !(e.buttons & 1)) return
      const { sensitivity, invertY } = useSettings.getState()
      Object.assign(orbit, applyLook(orbit, e.movementX, e.movementY, { sensitivity, invertY }))
    }
    const onWheel = (e: WheelEvent) => {
      if (!playing()) return
      e.preventDefault()
      Object.assign(orbit, applyZoom(orbit, e.deltaY))
    }
    const onLockChange = () => {
      if (document.pointerLockElement !== canvas) useGameStore.getState().pause()
    }
    canvas.addEventListener('click', onClick)
    window.addEventListener('mousemove', onMove)
    canvas.addEventListener('wheel', onWheel, { passive: false })
    document.addEventListener('pointerlockchange', onLockChange)
    return () => {
      canvas.removeEventListener('click', onClick)
      window.removeEventListener('mousemove', onMove)
      canvas.removeEventListener('wheel', onWheel)
      document.removeEventListener('pointerlockchange', onLockChange)
    }
  }, [canvas])
}
