// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { FIRST_PAINT_FONTS, fontPreloadTags } from './fontPreload'

const built = [
  'assets/index-CzBoKc0O.js',
  'assets/ibm-plex-mono-latin-400-normal-B6RhGwqP.woff2',
  'assets/ibm-plex-mono-latin-500-normal-DCk7SIos.woff2',
  'assets/ibm-plex-mono-cyrillic-ext-400-normal-xuaO2J-f.woff2',
  'assets/barlow-condensed-latin-800-italic-Cnej2eWp.woff2',
  'assets/barlow-condensed-latin-800-italic-Cnej2eWp.woff',
  'assets/barlow-condensed-latin-ext-800-italic-BbzArEj4.woff2',
  'assets/barlow-condensed-latin-700-normal-v1xN8_Wq.woff2',
  'assets/space-grotesk-latin-400-normal-CJ-V5oYT.woff2',
  'assets/space-grotesk-latin-500-normal-lFbtlQH6.woff2',
  'assets/space-grotesk-vietnamese-400-normal-B7xT_GF5.woff2',
]

describe('fontPreloadTags', () => {
  it('preloads the latin woff2 of each first-paint font, once, with the base path', () => {
    const tags = fontPreloadTags(built, '/')
    expect(tags.map((t) => t.attrs.href)).toEqual([
      '/assets/ibm-plex-mono-latin-400-normal-B6RhGwqP.woff2',
      '/assets/ibm-plex-mono-latin-500-normal-DCk7SIos.woff2',
      '/assets/barlow-condensed-latin-800-italic-Cnej2eWp.woff2',
      '/assets/barlow-condensed-latin-700-normal-v1xN8_Wq.woff2',
      '/assets/space-grotesk-latin-400-normal-CJ-V5oYT.woff2',
      '/assets/space-grotesk-latin-500-normal-lFbtlQH6.woff2',
    ].sort())
    expect(tags.length).toBe(FIRST_PAINT_FONTS.length)
  })

  it('writes a font preload the browser will reuse (as=font, woff2 type, crossorigin)', () => {
    const [tag] = fontPreloadTags(built, '/portfolio/')
    expect(tag).toEqual({
      tag: 'link',
      injectTo: 'head',
      attrs: { rel: 'preload', as: 'font', type: 'font/woff2', crossorigin: '', href: expect.stringMatching(/^\/portfolio\/assets\/.+\.woff2$/) },
    })
  })

  it('ignores the other subsets and formats, and adds nothing when a font is missing', () => {
    const hrefs = fontPreloadTags(built, '/').map((t) => t.attrs.href)
    expect(hrefs.some((h) => /latin-ext|cyrillic|vietnamese|\.woff$/.test(h))).toBe(false)
    expect(fontPreloadTags(['assets/index.js'], '/')).toEqual([])
  })
})
