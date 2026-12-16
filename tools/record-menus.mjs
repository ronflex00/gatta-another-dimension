// Records the recruiter menu: a navigation video, a few captures, and frame times during fast
// navigation and screen changes (GPU Chromium). Usage:
//   node tools/record-menus.mjs [baseUrl] [outDir]      (default: the dev server on 5173)
import { mkdirSync, readdirSync, renameSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from '@playwright/test'

const [base = 'http://127.0.0.1:5173', out = 'docs/screenshots/phase-6/menus'] = process.argv.slice(2)
mkdirSync(out, { recursive: true })
const videoTmp = join(out, '.video-tmp')
const gpuArgs = ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=vulkan', '--enable-features=Vulkan']
const browser = await chromium.launch({ args: gpuArgs })
const errors = []
const watch = (page) => {
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
}
const pause = (page, ms) => page.waitForTimeout(ms)

// Frame recorder: rAF timestamps between start() and stop().
const recorder = () => {
  window.__frames = []
  let on = true
  const tick = (t) => { window.__frames.push(t); if (on) requestAnimationFrame(tick) }
  requestAnimationFrame(tick)
  window.__stopFrames = () => { on = false }
}
const summarize = async (page, label) => {
  const f = await page.evaluate(() => { window.__stopFrames(); return window.__frames })
  const d = f.slice(1).map((t, i) => t - f[i]).sort((a, b) => a - b)
  const pct = (p) => d[Math.min(d.length - 1, Math.floor(d.length * p))]
  const r = { label, frames: d.length, avgMs: +(d.reduce((a, b) => a + b, 0) / d.length).toFixed(2), p95Ms: +pct(0.95).toFixed(2), maxMs: +d[d.length - 1].toFixed(2), over20ms: d.filter((x) => x > 20).length }
  console.log(JSON.stringify(r))
  return r
}

// ---------- desktop, with video ----------
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, recordVideo: { dir: videoTmp, size: { width: 1440, height: 900 } } })
const page = await ctx.newPage()
watch(page)
await page.goto(`${base}/?mode=recruteur`)
await page.getByRole('navigation', { name: /sections/i }).waitFor()
await pause(page, 900)
await page.screenshot({ path: `${out}/01-menu.png` })

for (let i = 0; i < 3; i++) { await page.keyboard.press('ArrowDown'); await pause(page, 420) }
await page.screenshot({ path: `${out}/02-menu-projets.png` })
// mid-selection (overshoot frame)
await page.keyboard.press('ArrowDown')
await pause(page, 60)
await page.screenshot({ path: `${out}/03-menu-overshoot.png` })
await pause(page, 400)
await page.keyboard.press('ArrowUp')
await pause(page, 500)

// open Projets: catch the wipe, then the settled screen
await page.keyboard.press('Enter')
await pause(page, 120)
await page.screenshot({ path: `${out}/04-wipe.png` })
await pause(page, 700)
await page.screenshot({ path: `${out}/05-projets.png` })
for (let i = 0; i < 3; i++) { await page.keyboard.press('ArrowRight'); await pause(page, 450) }
await page.keyboard.press('ArrowRight')
await pause(page, 600)
await page.screenshot({ path: `${out}/06-projets-carte-3.png` })
await page.keyboard.press('Escape')
await pause(page, 700)
await page.screenshot({ path: `${out}/07-retour-menu.png` })
const focusBack = await page.evaluate(() => document.activeElement?.textContent)

// mouse: hover an entry, wheel, right click back
await page.getByRole('button', { name: 'Compétences' }).hover()
await pause(page, 400)
await page.mouse.wheel(0, 120)
await pause(page, 400)
await page.getByRole('button', { name: 'Formation' }).click()
await pause(page, 800)
await page.screenshot({ path: `${out}/08-formation-provisoire.png` })
await page.mouse.click(700, 500, { button: 'right' })
await pause(page, 600)

// frame times: 16 fast moves (60 ms apart), then 3 open/close cycles
await page.evaluate(recorder)
for (let i = 0; i < 16; i++) { await page.keyboard.press('ArrowDown'); await pause(page, 60) }
await pause(page, 300)
const nav = await summarize(page, 'fast navigation (16 moves, 60 ms apart)')
await page.evaluate(recorder)
for (let i = 0; i < 3; i++) {
  await page.keyboard.press('4'); await pause(page, 550)
  await page.keyboard.press('Escape'); await pause(page, 450)
}
const screens = await summarize(page, 'screen changes (3 × open + back)')
// interruption: open then immediately back, twice
await page.keyboard.press('4'); await pause(page, 40); await page.keyboard.press('Escape'); await pause(page, 500)
const interrupted = await page.evaluate(() => ({ nav: !!document.querySelector('nav[aria-label="Sections"]'), wipeVisible: getComputedStyle(document.querySelector('.rwipe')).visibility }))
await ctx.close()
const vids = readdirSync(videoTmp).filter((f) => f.endsWith('.webm'))
if (vids[0]) renameSync(join(videoTmp, vids[0]), join(out, 'navigation.webm'))
rmSync(videoTmp, { recursive: true, force: true })

// ---------- reduced motion ----------
const rctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })
const rpage = await rctx.newPage()
watch(rpage)
await rpage.goto(`${base}/?mode=recruteur`)
await rpage.getByRole('navigation', { name: /sections/i }).waitFor()
await rpage.keyboard.press('4')
await rpage.getByRole('heading', { level: 2, name: 'Projets' }).waitFor()
await pause(rpage, 300)
await rpage.screenshot({ path: `${out}/09-reduced-motion-projets.png` })
await rctx.close()

// ---------- phone page ----------
const mctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 })
const mpage = await mctx.newPage()
watch(mpage)
await mpage.goto(`${base}/`)
await mpage.getByRole('navigation', { name: /sections/i }).waitFor()
await pause(mpage, 800)
await mpage.screenshot({ path: `${out}/10-mobile-menu.png` })
await mpage.getByRole('button', { name: 'Projets' }).tap()
await pause(mpage, 900)
await mpage.screenshot({ path: `${out}/11-mobile-projets.png` })
await mctx.close()

await browser.close()
console.log(JSON.stringify({ focusBack, interrupted, errors }, null, 2))
console.log(JSON.stringify({ nav, screens }))
