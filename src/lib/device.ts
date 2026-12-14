/** Device facts the fallback decision depends on (read once at boot). */
export interface DeviceEnv {
  search: string
  coarsePointer: boolean
  /** Shortest viewport side in CSS px. */
  minSide: number
  webgl2: boolean
}

export const PHONE_MAX_SIDE = 700

/** 2D fallback for phones and browsers without WebGL2. `?force3d` bypasses the phone check. */
export function needsFallback(env: DeviceEnv): boolean {
  if (!env.webgl2) return true
  if (new URLSearchParams(env.search).has('force3d')) return false
  return env.coarsePointer && env.minSide < PHONE_MAX_SIDE
}

export function wantsRecruiterMode(search: string): boolean {
  return new URLSearchParams(search).get('mode') === 'recruteur'
}

export function readDeviceEnv(win: Window): DeviceEnv {
  let webgl2 = false
  try {
    webgl2 = !!win.document.createElement('canvas').getContext('webgl2')
  } catch {
    webgl2 = false
  }
  return {
    search: win.location.search,
    coarsePointer: win.matchMedia?.('(pointer: coarse)').matches ?? false,
    minSide: Math.min(win.innerWidth, win.innerHeight),
    webgl2,
  }
}
