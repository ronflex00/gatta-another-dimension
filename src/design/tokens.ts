/**
 * Design tokens: the single source for colours, type, spacing, radii, shadows and motion.
 * The CSS mirror lives in src/styles.css (@theme and :root); tokens.test.ts keeps both in sync.
 * UI components use these (or the CSS variables), never raw values.
 */
export const colors = {
  ink: '#111116',
  red: '#EF3E42',
  cream: '#FFF4E6',
  yellow: '#F7C843',
  cyan: '#5BBEC8',
  /** A lifted ink for panels on the ink background. */
  inkSoft: '#1E1C24',
  /** Darker red for the selection's echo band and pressed states. */
  redDeep: '#A8202A',
} as const

export const fonts = {
  display: '"Barlow Condensed", "Arial Narrow", sans-serif',
  body: '"Space Grotesk", system-ui, sans-serif',
  mono: '"IBM Plex Mono", ui-monospace, monospace',
} as const

/** Type scale (CSS lengths). The menus play with extreme contrasts: mega vs micro. */
export const type = {
  mega: 'clamp(4.5rem, 12vw, 11rem)',
  /** The menu's preview title: big, but it shares the row with the list and the avatar. */
  hero: 'clamp(3rem, 5.2vw, 6rem)',
  title: 'clamp(2.75rem, 6vw, 5.5rem)',
  entry: 'clamp(1.5rem, 2.9vw, 2.6rem)',
  lead: '1.25rem',
  body: '1rem',
  small: '0.875rem',
  micro: '0.75rem',
} as const

export const space = {
  xs: '0.25rem',
  sm: '0.5rem',
  md: '1rem',
  lg: '1.5rem',
  xl: '2.5rem',
  xxl: '4rem',
} as const

/** The style is angular: no rounded corners except tiny chips. */
export const radii = { none: '0px', chip: '2px' } as const

/** Hard offset shadows (no blur): the collage look. */
export const shadows = {
  hard: `6px 6px 0 ${colors.ink}`,
  hardRed: `6px 6px 0 ${colors.red}`,
  hardCream: `5px 5px 0 ${colors.cream}`,
} as const

/**
 * GSAP durations (seconds) and eases. Budgets from the Phase 6 brief: moving between entries
 * ≤ 180 ms, changing screen ≤ 450 ms, going back shorter. Everything is interruptible.
 */
export const motion = {
  snap: 0.22,
  base: 0.38,
  slow: 0.6,
  easeOut: 'power3.out',
  easeIn: 'power2.in',
  punch: 'back.out(1.8)',
  /** Selection moving to another entry (overshoot then settle). */
  nav: 0.16,
  /** The diagonal bands covering the screen. */
  wipe: 0.18,
  /** Pieces of the new screen entering, one after another. */
  piece: 0.13,
  stagger: 0.018,
  /** Going back: the same, shorter. */
  wipeBack: 0.12,
  /** prefers-reduced-motion / « réduire les animations »: plain fades. */
  fade: 0.12,
  overshoot: 'back.out(2.6)',
  slam: 'expo.out',
  sweep: 'power2.inOut',
  /** Budgets, checked by the tests against the real timelines. */
  budgetNav: 0.18,
  budgetScreen: 0.45,
} as const

export type ColorToken = keyof typeof colors

/** Text/background pairs used by the UI, with the WCAG ratio each must reach. */
export const textPairs: readonly { fg: ColorToken; bg: ColorToken; min: number; use: string }[] = [
  { fg: 'cream', bg: 'ink', min: 4.5, use: 'body text, menu entries' },
  { fg: 'cream', bg: 'inkSoft', min: 4.5, use: 'panels' },
  { fg: 'ink', bg: 'red', min: 4.5, use: 'selected entry, CV button' },
  { fg: 'ink', bg: 'cream', min: 4.5, use: 'tags, buttons' },
  { fg: 'ink', bg: 'yellow', min: 4.5, use: 'badges' },
  { fg: 'yellow', bg: 'ink', min: 4.5, use: 'kickers, notes' },
  { fg: 'cyan', bg: 'ink', min: 4.5, use: 'meta text, links' },
  { fg: 'red', bg: 'ink', min: 4.5, use: 'numbers, kickers' },
  { fg: 'redDeep', bg: 'cream', min: 4.5, use: 'notes on cream cards' },
  { fg: 'cream', bg: 'red', min: 3, use: 'large display text only (≥ 24 px bold)' },
]

/** WCAG 2.x contrast ratio of two #RRGGBB colours. */
export function contrast(a: string, b: string): number {
  const lum = (hex: string) => {
    const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
    return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!
  }
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p) as [number, number]
  return (x + 0.05) / (y + 0.05)
}
