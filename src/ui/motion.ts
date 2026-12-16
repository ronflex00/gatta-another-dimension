import { useSettings } from '../store/useSettings'

/**
 * GSAP animations run only when the browser supports matchMedia, the system does not ask for
 * reduced motion, and the « réduire les animations » option is off. Otherwise: plain fades.
 */
export function motionAllowed(): boolean {
  if (useSettings.getState().reduceMotion) return false
  return typeof window.matchMedia === 'function' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches
}
