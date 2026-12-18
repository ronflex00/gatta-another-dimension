/**
 * Build-time helper (used by vite.config.ts): the fonts on screen at the first paint (intro and recruiter
 * mode) are only requested once the CSS is parsed, after React has painted with the fallback fonts, so
 * the text reflows when they arrive (CLS 0.31 on mobile). Preloading their latin woff2 from index.html
 * starts them with the scripts. The other subsets load on demand through unicode-range.
 */
export const FIRST_PAINT_FONTS = [
  'barlow-condensed-latin-700-normal',
  'barlow-condensed-latin-800-italic',
  'ibm-plex-mono-latin-400-normal',
  'ibm-plex-mono-latin-500-normal',
  'space-grotesk-latin-400-normal',
  'space-grotesk-latin-500-normal',
] as const

export interface PreloadTag {
  tag: 'link'
  injectTo: 'head'
  attrs: { rel: 'preload'; as: 'font'; type: 'font/woff2'; crossorigin: ''; href: string }
}

/** One preload per first-paint font found among the built files (`assets/<name>-<hash>.woff2`). */
export function fontPreloadTags(files: readonly string[], base: string): PreloadTag[] {
  const hrefs = new Set<string>()
  for (const name of FIRST_PAINT_FONTS) {
    const file = files.find((f) => new RegExp(`(^|/)${name}-[\\w-]+\\.woff2$`).test(f))
    if (file) hrefs.add(base + file)
  }
  return [...hrefs].sort().map((href) => ({
    tag: 'link',
    injectTo: 'head',
    attrs: { rel: 'preload', as: 'font', type: 'font/woff2', crossorigin: '', href },
  }))
}
