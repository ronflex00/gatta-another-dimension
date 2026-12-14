export function requestWorldPointerLock(): void {
  const canvas = document.querySelector<HTMLCanvasElement>('canvas[data-world]')
  try {
    void canvas?.requestPointerLock?.()
  } catch {
    // Pointer lock can be refused (iframe, headless, no gesture): drag-to-look still works.
  }
}

export function releasePointerLock(): void {
  if (document.pointerLockElement) document.exitPointerLock?.()
}
