// In-game stills of an avatar GLB with the game's own camera, lights and world: the request for
// /models/gatta-avatar.glb is answered with the candidate file, nothing in the game is changed.
//   node tools/capture-avatar-ingame.mjs <outDir> <label> [candidate.glb] [baseUrl]
// Without a candidate the shipped avatar is used. Stills: the spawn view on the plaza after a few
// seconds of idle, then the avatar facing the plaza (-Z) seen from the front 3/4 and from the front.
import { mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from '@playwright/test'

const [out, label, glb, base = 'http://127.0.0.1:5173'] = process.argv.slice(2)
mkdirSync(out, { recursive: true })
const browser = await chromium.launch({ args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=vulkan', '--enable-features=Vulkan'] })
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
if (glb) {
  const body = readFileSync(glb)
  await page.route('**/models/gatta-avatar.glb', (route) => route.fulfill({ status: 200, contentType: 'model/gltf-binary', body }))
}
await page.addInitScript(() => localStorage.setItem('gatta.quality.v1', 'high'))
await page.goto(`${base}/?debug`)
await page.getByRole('button', { name: /explorer le quartier/i }).click()
await page.waitForFunction(() => window.__gatta?.renderer.info.render.calls > 0 && window.__gatta.playerState.grounded && window.__gatta.scene.getObjectByName('GattaAvatar'), null, { timeout: 90000 })
await page.waitForTimeout(3500)
await page.screenshot({ path: join(out, `${label}-spawn.png`) })

// face the plaza: a short step forward (camera behind, -Z), then idle
await page.evaluate(() => Object.assign(window.__gatta.orbit, { yaw: 0, pitch: 0.18, distance: 4.2 }))
await page.keyboard.down('w')
await page.waitForTimeout(350)
await page.keyboard.up('w')
await page.waitForTimeout(2500)
const shot = async (name, yaw, pitch, distance) => {
  await page.evaluate(([yaw, pitch, distance]) => Object.assign(window.__gatta.orbit, { yaw, pitch, distance }), [yaw, pitch, distance])
  await page.waitForTimeout(900)
  await page.screenshot({ path: join(out, `${label}-${name}.png`) })
}
await shot('front34', (3 * Math.PI) / 4, 0.12, 3.2)
await shot('front', Math.PI, 0.08, 2.6)
console.log(JSON.stringify({ label, glb: glb ?? 'shipped', errors }))
await browser.close()
