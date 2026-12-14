/** GSAP animations run only when the browser supports matchMedia and motion is not reduced. */
export function motionAllowed(): boolean {
  return typeof window.matchMedia === 'function' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches
}
