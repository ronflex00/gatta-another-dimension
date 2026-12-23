// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { shareTags } from './siteUrl'

const html = `<head>
    <meta property="og:image" content="/og-image.png" />
    <meta name="twitter:card" content="summary_large_image" />
  </head>`

describe('shareTags', () => {
  it('leaves the page as it is while no site URL is set', () => {
    expect(shareTags(html, undefined)).toBe(html)
    expect(shareTags(html, '')).toBe(html)
  })

  it('makes the share image absolute and adds og:url and the canonical link', () => {
    const out = shareTags(html, 'https://gatta.example/')
    expect(out).toContain('<meta property="og:image" content="https://gatta.example/og-image.png" />')
    expect(out).toContain('<meta property="og:url" content="https://gatta.example/" />')
    expect(out).toContain('<link rel="canonical" href="https://gatta.example/" />')
    expect(out.indexOf('canonical')).toBeLessThan(out.indexOf('</head>'))
  })

  it('accepts a URL without the trailing slash, or under a sub-path', () => {
    expect(shareTags(html, 'https://gatta.example')).toContain('content="https://gatta.example/og-image.png"')
    expect(shareTags(html, 'https://me.example/portfolio')).toContain('content="https://me.example/portfolio/og-image.png"')
  })

  it('refuses anything but an absolute http(s) URL, so a typo cannot ship', () => {
    expect(() => shareTags(html, 'gatta.example')).toThrow(/SITE_URL/)
    expect(() => shareTags(html, 'javascript:alert(1)')).toThrow(/SITE_URL/)
  })
})
