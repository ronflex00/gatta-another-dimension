/**
 * Design tokens: the single source for colours, fonts and motion.
 * The CSS mirror lives in src/styles/index.css (@theme); keep both in sync.
 */
export const colors = {
  ink: '#111116',
  red: '#EF3E42',
  cream: '#FFF4E6',
  yellow: '#F7C843',
  cyan: '#5BBEC8',
} as const

export const fonts = {
  display: '"Barlow Condensed", "Arial Narrow", sans-serif',
  body: '"Space Grotesk", system-ui, sans-serif',
  mono: '"IBM Plex Mono", ui-monospace, monospace',
} as const

/** GSAP eases and durations (seconds). */
export const motion = {
  snap: 0.22,
  base: 0.38,
  slow: 0.6,
  easeOut: 'power3.out',
  easeIn: 'power2.in',
  punch: 'back.out(1.8)',
} as const

export type ColorToken = keyof typeof colors
