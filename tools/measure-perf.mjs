// Measures the running game: GPU, draw calls, triangles and frame rate at a few viewpoints.
// Usage: node tools/measure-perf.mjs [label]   (needs `npm run build`; serves dist with vite preview)
import { preview } from 'vite'
import { chromium } from '@playwright/test'

const label = process.argv[2] ?? 'run'
const server = await preview({ preview: { port: 4179, strictPort: true }, logLevel: 'error' })
const gpuArgs = ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=vulkan', '--enable-features=Vulkan', '--disable-frame-rate-limit', '--disable-gpu-vsync']
const browser = await chromium.launch({ args: gpuArgs })
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
  await page.goto('http://localhost:4179/?debug')
  await page.getByRole('button', { name: /explorer le quartier/i }).click()
  await page.waitForFunction(() => window.__gatta?.playerState.grounded && window.__gatta.scene.getObjectByName('GattaAvatar'), null, { timeout: 60000 })
  await page.waitForTimeout(1500)
  const gpu = await page.evaluate(() => {
    const gl = window.__gatta.renderer.getContext()
    const ext = gl.getExtension('WEBGL_debug_renderer_info')
    return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'unknown'
  })
  const views = [
    { name: 'spawn', yaw: 0, pitch: 0.32, distance: 5.2 },
    { name: 'spawn-wide', yaw: Math.PI * 0.75, pitch: 0.5, distance: 9 },
    // the court with its four spot lights, seen from the gate
    { name: 'court', at: [0, -64.5], yaw: 0, pitch: 0.28, distance: 6 },
  ]
  const rows = []
  for (const v of views) {
    await page.evaluate((v) => {
      if (v.at) window.__gatta.playerState.body.setTranslation({ x: v.at[0], y: 0.3, z: v.at[1] }, true)
      Object.assign(window.__gatta.orbit, { yaw: v.yaw, pitch: v.pitch, distance: v.distance })
    }, v)
    await page.waitForTimeout(800)
    rows.push({ view: v.name, ...(await page.evaluate(() => new Promise((res) => {
      const r = window.__gatta.renderer
      let frames = 0
      const t0 = performance.now()
      const tick = () => {
        frames++
        if (performance.now() - t0 < 3000) requestAnimationFrame(tick)
        else res({ fps: Math.round(frames / ((performance.now() - t0) / 1000)), calls: r.info.render.calls, triangles: r.info.render.triangles, geometries: r.info.memory.geometries, textures: r.info.memory.textures })
      }
      requestAnimationFrame(tick)
    }))) })
  }
  // 5 SHOTS in active play (ball in the air), in high then low quality
  const measure = () => page.evaluate(() => new Promise((res) => {
    const r = window.__gatta.renderer
    let frames = 0
    const t0 = performance.now()
    const tick = () => {
      frames++
      if (performance.now() - t0 < 2500) requestAnimationFrame(tick)
      else res({ fps: Math.round(frames / ((performance.now() - t0) / 1000)), calls: r.info.render.calls, triangles: r.info.render.triangles, geometries: r.info.memory.geometries, textures: r.info.memory.textures })
    }
    requestAnimationFrame(tick)
  }))
  const ball = await page.evaluate(() => window.__gatta.zones.find((z) => z.id === 'ball'))
  await page.evaluate(([x, z]) => window.__gatta.playerState.body.setTranslation({ x, y: 0.3, z }, true), [ball.x, ball.z])
  await page.waitForTimeout(600)
  await page.keyboard.press('KeyE')
  for (const quality of ['high', 'low']) {
    await page.evaluate((q) => window.__gatta.shots.settings.getState().setQualityMode(q), quality)
    await page.waitForFunction(() => window.__gatta.shots.store.getState().game.step === 'ready', null, { timeout: 30000 })
    await page.waitForTimeout(700)
    await page.mouse.move(800, 380)
    await page.mouse.down()
    await page.waitForTimeout(780)
    await page.mouse.up()
    await page.waitForFunction(() => window.__gatta.shots.store.getState().game.step === 'flight')
    rows.push({ view: `5shots-play-${quality}`, ...(await measure()) })
  }
  await page.evaluate(() => window.__gatta.shots.settings.getState().setQualityMode('auto'))
  console.log(JSON.stringify({ label, gpu, rows }, null, 1))
} finally {
  await browser.close()
  server.httpServer.close()
}
