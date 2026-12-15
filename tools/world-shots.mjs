// Captures the district from fixed viewpoints (real GPU when available). Dev server, ?debug.
// Usage: node tools/world-shots.mjs outDir [name ...]
import { createServer } from 'vite'
import { chromium } from '@playwright/test'

export const VIEWS = {
  spawn: { at: [0, 4], yaw: 0, pitch: 0.3, distance: 5.2 },
  'plaza-high': { at: [0, 6], yaw: 0.6, pitch: 0.75, distance: 9 },
  'plaza-south': { at: [0, -8], yaw: Math.PI, pitch: 0.35, distance: 8 },
  'main-street': { at: [0, -24], yaw: 0, pitch: 0.25, distance: 6 },
  'to-court': { at: [1, -48], yaw: 0.1, pitch: 0.3, distance: 6 },
  alley: { at: [24, 0], yaw: -Math.PI / 2, pitch: 0.3, distance: 6 },
  'alley-end': { at: [38, 0], yaw: -Math.PI / 2, pitch: 0.2, distance: 5 },
  'west-street': { at: [-24, 0], yaw: Math.PI / 2, pitch: 0.3, distance: 6 },
  hobbies: { at: [2, -34.5], yaw: -Math.PI / 2, pitch: 0.2, distance: 5 },
  pigeons: { at: [-3.2, 3.2], yaw: 2.36, pitch: 0.35, distance: 4.5 },
  sky: { at: [0, -30], yaw: 0.2, pitch: -0.35, distance: 4 },
  smoke: { at: [-4, -4], yaw: 0.75, pitch: -0.3, distance: 5 },
  'court-gate': { at: [0, -56], yaw: 0, pitch: 0.2, distance: 6 },
  'court-lot': { at: [0, -70], yaw: 0.4, pitch: 0.45, distance: 9 },
  // Phase 3.5: personal touches
  parcours: { at: [-7, 8], yaw: Math.PI / 2 + 0.25, pitch: 0.22, distance: 7 },
  flag: { at: [-8.5, 7], yaw: 2.56, pitch: -0.32, distance: 4 },
  mural: { at: [-10.5, 11], yaw: Math.PI, pitch: 0.05, distance: 8 },
  wax: { at: [-10.5, 9.5], yaw: Math.PI / 2, pitch: 0.55, distance: 4 },
  'car-rapide': { at: [-26, -1.5], yaw: 2.34, pitch: 0.2, distance: 5 },
  poster: { at: [5.55, 12.6], yaw: Math.PI, pitch: 0.1, distance: 4 },
  ticker: { at: [4.2, -8.5], yaw: 0, pitch: 0.1, distance: 5 },
  'hobby-corner': { at: [2.4, -33], yaw: -Math.PI / 2 - 0.5, pitch: 0.2, distance: 5 },
  dumpster: { at: [24.5, 0.5], yaw: -0.75, pitch: 0.25, distance: 3.5 },
  shutter: { at: [-2.5, -45.6], yaw: Math.PI / 2, pitch: 0.12, distance: 4 },
  'court-tag': { at: [0, -66], yaw: Math.PI, pitch: -0.25, distance: 5 },
  'cat-asleep': { at: [40.5, 0], yaw: -Math.PI / 2, pitch: 0.2, distance: 3 },
  // Phase 4: court
  'court-entry': { at: [0, -64.5], yaw: 0, pitch: 0.28, distance: 6 },
  'court-high': { at: [0, -72], yaw: 0, pitch: 1.1, distance: 14 },
  hoop: { at: [0.4, -76.6], yaw: 0.2, pitch: -0.3, distance: 2.2, noAvatar: true },
  ball: { at: [0.25, -70.1], yaw: 0.7, pitch: 0.35, distance: 1.1, noAvatar: true },
  'court-side': { at: [-6, -70], yaw: -1.2, pitch: 0.3, distance: 7 },
  'cat-awake': { at: [45.2, 0.8], yaw: -Math.PI / 2 - 0.3, pitch: 0.25, distance: 2.6 },
}
const [outDir = 'docs/screenshots/phase-3', ...only] = process.argv.slice(2)
const server = await createServer({ server: { port: 5181, strictPort: true }, logLevel: 'error' })
await server.listen()
const browser = await chromium.launch({ args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=vulkan', '--enable-features=Vulkan'] })
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  await page.goto('http://localhost:5181/?debug')
  await page.getByRole('button', { name: /explorer le quartier/i }).click()
  await page.waitForFunction(() => window.__gatta?.playerState.grounded, null, { timeout: 60000 })
  await page.waitForTimeout(1500)
  for (const [name, v] of Object.entries(VIEWS)) {
    if (only.length && !only.includes(name)) continue
    await page.evaluate((v) => {
      const g = window.__gatta
      g.playerState.body.setTranslation({ x: v.at[0], y: 0.3, z: v.at[1] }, true)
      Object.assign(g.orbit, { yaw: v.yaw, pitch: v.pitch, distance: v.distance })
      // detail shots: hide the player's meshes (skinned avatar or placeholder) so the subject shows
      g.scene.traverse((o) => { if (o.isSkinnedMesh || o.userData.avatarPart) o.visible = !v.noAvatar })
    }, v)
    await page.waitForTimeout(900)
    await page.screenshot({ path: `${outDir}/${name}.png` })
  }
  const info = await page.evaluate(() => ({ calls: window.__gatta.renderer.info.render.calls, triangles: window.__gatta.renderer.info.render.triangles }))
  console.log(JSON.stringify({ info, errors }))
} finally {
  await browser.close()
  await server.close()
}
