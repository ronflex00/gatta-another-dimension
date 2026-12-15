export const BLINK = {
  period: 3.7, // s between blinks
  duration: 0.16, // s
  closed: 0.03, // eye bone Y scale when fully shut
} as const

/** Eye bone Y scale over time: 1 = open, BLINK.closed = shut (smooth close/open). */
export function eyeOpenness(time: number): number {
  const u = (time % BLINK.period) / BLINK.duration
  if (u <= 0 || u >= 1) return 1
  return Math.max(BLINK.closed, 1 - (1 - BLINK.closed) * Math.sin(Math.PI * u))
}
