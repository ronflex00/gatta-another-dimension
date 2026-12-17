// Face legibility at the hardest spots of the district: the avatar faces the camera, the light behind it.
//   node tools/capture-face-light.mjs <outDir> [--before] [baseUrl]
// --before serves toonify.ts with the face lighting off (fill, floor, hue lock at 0), to compare.
// Nothing in the game or the world is changed; the dev server must be running (npm run dev).
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from '@playwright/test'

const args = process.argv.slice(2)
const before = args.includes('--before')
const [out, base = 'http://127.0.0.1:5173'] = args.filter((a) => a !== '--before')
mkdirSync(out, { recursive: true })

// camera yaw: the camera sits at target + (sin yaw, cos yaw) * distance
const SUN_BEHIND = Math.atan2(0.78, -0.42) // camera on the side away from the sun: the sun lights the back
export const SPOTS = {
  'contre-jour-soleil': { at: [0, 4], yaw: SUN_BEHIND, pitch: 0.02, distance: 1.5 },
  'vitrine-dos': { at: [2, -34.5], yaw: -Math.PI / 2, pitch: 0.02, distance: 1.5 },
  'neon-ticker': { at: [4.2, -8.5], yaw: 0, pitch: 0.0, distance: 1.5 },
  'ruelle-sombre': { at: [38, 0], yaw: -Math.PI / 2, pitch: 0.02, distance: 1.5 },
  'terrain-projecteurs': { at: [0, -64.5], yaw: 0, pitch: 0.02, distance: 1.5 },
}

const browser = await chromium.launch({ args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=vulkan', '--enable-features=Vulkan'] })
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
if (before) {
  await page.route('**/src/game/avatar/toonify.ts*', async (route) => {
    const res = await route.fetch()
    const body = (await res.text())
      .replace(/\b(fill|floor|hueLock):\s*0?\.\d+/g, '$1: 0') // Vite serves `fill: .32`
    await route.fulfill({ response: res, body })
  })
}
await page.addInitScript(() => localStorage.setItem('gatta.quality.v1', 'high'))
await page.goto(`${base}/?debug`)
await page.getByRole('button', { name: /explorer le quartier/i }).click()
await page.waitForFunction(() => window.__gatta?.renderer.info.render.calls > 0 && window.__gatta.playerState.grounded && window.__gatta.scene.getObjectByName('GattaAvatar'), null, { timeout: 90000 })
await page.waitForTimeout(2500)
// no point of interest: once idle, the avatar looks at the camera (pickLookTarget), face toward us
await page.evaluate(() => Object.defineProperty(window.__gatta.playerState, 'poi', { get: () => null, set: () => {} }))
for (const [name, v] of Object.entries(SPOTS)) {
  await page.evaluate((v) => {
    const g = window.__gatta
    g.playerState.body.setTranslation({ x: v.at[0], y: 0.3, z: v.at[1] }, true)
    g.playerState.lockYaw = v.yaw
    Object.assign(g.orbit, { yaw: v.yaw, pitch: v.pitch, distance: v.distance })
  }, v)
  await page.waitForTimeout(4200)
  await page.screenshot({ path: join(out, `${before ? 'avant' : 'apres'}-${name}.png`) })
}
console.log(JSON.stringify({ before, errors }))
await browser.close()
