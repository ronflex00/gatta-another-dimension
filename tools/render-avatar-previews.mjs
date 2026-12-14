// Renders turnaround sheets of every generated variant with the real runtime look (toon + outline).
// Usage: node tools/render-avatar-previews.mjs [outDir] [variants...]
import { createServer } from 'vite'
import { chromium } from '@playwright/test'

const outDir = process.argv[2] ?? 'docs/screenshots/phase-2/variantes'
const variants = process.argv.slice(3).length ? process.argv.slice(3) : ['v1', 'v2', 'v3']
const server = await createServer({ server: { port: 5179, strictPort: true }, logLevel: 'error' })
await server.listen()
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const shots = [
  { view: 'sheet', w: 1600, h: 900 },
  { view: 'front', w: 700, h: 1000 },
  { view: 'threequarter', w: 700, h: 1000 },
  { view: 'side', w: 700, h: 1000 },
  { view: 'back', w: 700, h: 1000 },
  { view: 'face', w: 900, h: 900 },
]
try {
  for (const v of variants) {
    for (const s of shots) {
      const page = await browser.newPage({ viewport: { width: s.w, height: s.h } })
      const errors = []
      page.on('pageerror', (e) => errors.push(e.message))
      await page.goto(`http://localhost:5179/avatar-preview.html?variant=${v}&view=${s.view}`)
      await page.waitForFunction(() => window.__ready || window.__error, null, { timeout: 60000 })
      const err = await page.evaluate(() => window.__error)
      if (err || errors.length) throw new Error(`${v}/${s.view}: ${err ?? errors.join('; ')}`)
      await page.screenshot({ path: `${outDir}/${v}-${s.view}.png` })
      if (s.view === 'sheet') console.log(v, 'triangles', await page.evaluate(() => window.__tris))
      await page.close()
    }
  }
} finally {
  await browser.close()
  await server.close()
}
