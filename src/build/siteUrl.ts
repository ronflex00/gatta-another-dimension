/**
 * Build-time helper (vite.config.ts): link previews (Open Graph, X, LinkedIn) need absolute URLs. Once the
 * domain is chosen, build with SITE_URL=https://… to make the share image absolute and add og:url and the
 * canonical link. Without it the page is left as it is (relative image, fine for local previews).
 */
export function shareTags(html: string, siteUrl: string | undefined): string {
  if (!siteUrl) return html
  let site: URL
  try {
    site = new URL(siteUrl.endsWith('/') ? siteUrl : `${siteUrl}/`)
  } catch {
    throw new Error(`SITE_URL must be an absolute http(s) URL, got « ${siteUrl} »`)
  }
  if (site.protocol !== 'https:' && site.protocol !== 'http:') throw new Error(`SITE_URL must be an absolute http(s) URL, got « ${siteUrl} »`)
  const abs = (path: string) => new URL(path.replace(/^\//, ''), site).href
  return html
    .replace(/(<meta property="og:image" content=")([^"]+)(")/, (_, a: string, path: string, b: string) => a + abs(path) + b)
    .replace('</head>', `  <meta property="og:url" content="${site.href}" />\n    <link rel="canonical" href="${site.href}" />\n  </head>`)
}
