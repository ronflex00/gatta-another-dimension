// Renders posed frames of a rigged GLB. node tools/render-avatar-poses.mjs outDir src "rest,Walk:0.25" [sheet+front] [clear|sun|none]
// Env: HAIR=0 hides the locks, BALL=1 adds the ball, GRID=1 draws the proportion grid, LOD=far the light version.
import { createServer } from 'vite'
import { chromium } from '@playwright/test'
const [outDir, src, list, viewsArg, glasses = 'clear'] = process.argv.slice(2)
const server = await createServer({ root: process.cwd(), server: { port: 5179, strictPort: true }, logLevel: 'error' })
await server.listen()
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
try {
  for (const item of list.split(',')) {
    const [clip, t] = item.split(':')
    for (const view of (viewsArg ?? 'sheet').split('+')) {
      const page = await browser.newPage({ viewport: view === 'sheet' ? { width: 1600, height: 900 } : { width: 800, height: 900 } })
      const errs = []; page.on('pageerror', (e) => errs.push(e.message))
      const q = clip === 'rest' ? '' : clip === 'blink' ? `&blink=${t}` : `&clip=${clip}&t=${t}`
      await page.goto(`http://localhost:5179/avatar-preview.html?src=${src}&view=${view}${q}&glasses=${glasses}${process.env.BALL ? "&ball=1" : ""}${process.env.HAIR === '0' ? '&hair=0' : ''}${process.env.GRID ? '&grid=1' : ''}${process.env.LOD === 'far' ? '&lod=far' : ''}${process.env.PLUMB ? '&plumb=1' : ''}`)
      await page.waitForFunction(() => window.__ready || window.__error, null, { timeout: 60000 }).catch(() => {})
      const err = await page.evaluate(() => window.__error)
      if (err || errs.length) console.log('ERR', item, err, errs.join(';'))
      await page.screenshot({ path: `${outDir}/${glasses}-${clip}-${t ?? 0}-${view}.png` })
      if (item === list.split(',')[0]) console.log('clips', await page.evaluate(() => window.__clips))
      if (process.env.GRID) console.log('proportions', view, await page.evaluate(() => ({ heads: window.__heads, head: window.__head, height: window.__height })))
      await page.close()
    }
  }
} finally { await browser.close(); await server.close() }
