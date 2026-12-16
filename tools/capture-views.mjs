// Captures the same named views of the district, for before/after comparisons.
// node tools/capture-views.mjs <baseUrl> <outDir> [prefix] [view,view…]
import { mkdirSync } from 'node:fs'
import { chromium } from '@playwright/test'

const [base = 'http://127.0.0.1:5173', out = 'docs/screenshots/phase-6/branding', prefix = '', only] = process.argv.slice(2)
// player [x, z], point to look at [x, z], pitch, distance
export const VIEWS = {
  plaza: { at: [0, 9], look: [0, -15], pitch: 0.2, dist: 6.5 },
  'plaza-south': { at: [0, -4], look: [0, 15], pitch: 0.16, dist: 6 },
  overview: { at: [0, 6], look: [0, -15], pitch: 0.75, dist: 11 },
  'main-street': { at: [0, -36], look: [0, -60], pitch: 0.16, dist: 6 },
  'court-gate': { at: [0, -57], look: [0, -84], pitch: 0.18, dist: 5 },
  'court-back': { at: [0, -72], look: [0, -60], pitch: 0.22, dist: 6 },
  alley: { at: [21, 0.6], look: [29, -1.6], pitch: 0.16, dist: 4.5 },
  'alley-end': { at: [39, 0], look: [48, 0], pitch: 0.18, dist: 5 },
  'west-end': { at: [-41, 0], look: [-50, 0], pitch: 0.18, dist: 5 },
  arch: { at: [0, -50.5], look: [0, -61], pitch: -0.05, dist: 3.2 },
  journey: { at: [-10.5, 7.5], look: [-10.5, 15], pitch: 0.05, dist: 3.5 },
}
mkdirSync(out, { recursive: true })
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
await page.addInitScript(() => localStorage.setItem('gatta.quality.v1', 'high'))
await page.goto(`${base}/?debug${process.env.QUERY ? `&${process.env.QUERY}` : ''}`)
await page.getByRole('button', { name: /explorer le quartier/i }).click()
await page.waitForFunction(() => window.__gatta?.renderer.info.render.calls > 0 && window.__gatta.playerState.grounded, null, { timeout: 90000 })
await page.waitForTimeout(2500)
for (const [name, v] of Object.entries(VIEWS)) {
  if (only && !only.split(',').includes(name)) continue
  const yaw = Math.atan2(-(v.look[0] - v.at[0]), -(v.look[1] - v.at[1]))
  await page.evaluate(([x, z, yaw, pitch, dist]) => {
    const g = window.__gatta
    g.playerState.body.setTranslation({ x, y: 0.4, z }, true)
    Object.assign(g.orbit, { yaw, pitch, distance: dist })
  }, [v.at[0], v.at[1], yaw, v.pitch, v.dist])
  await page.waitForTimeout(2200)
  await page.screenshot({ path: `${out}/${prefix}${name}.png` })
  console.log('shot', name)
}
await browser.close()
