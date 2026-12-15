// Plays a 5 SHOTS round in a headless browser against a running dev/preview server and saves captures.
// Usage: node tools/play-5shots.mjs [baseUrl] [outDir]
import { chromium } from '@playwright/test'
const base = process.argv[2] ?? 'http://127.0.0.1:5173'
const out = process.argv[3] ?? 'docs/screenshots/phase-5'
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
const errors = []
const HOLD = Number(process.env.HOLD ?? 780)
page.on('pageerror', (e) => errors.push('pageerror ' + e.message))
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.type() + ' ' + m.text()) })
await page.goto(`${base}/?debug`)
await page.getByRole('button', { name: /explorer le quartier/i }).click()
await page.waitForFunction(() => window.__gatta && window.__gatta.renderer.info.render.calls > 0 && window.__gatta.playerState.grounded, null, { timeout: 90000 })
await page.waitForFunction(() => !!window.__gatta.shots.avatar.hand, null, { timeout: 60000 })
const ball = await page.evaluate(() => window.__gatta.zones.find((z) => z.id === 'ball'))
await page.evaluate(([x, z]) => window.__gatta.playerState.body.setTranslation({ x, y: 0.3, z }, true), [ball.x, ball.z])
await page.waitForTimeout(1200)
await page.keyboard.press('KeyE')
await page.waitForTimeout(500)
await page.screenshot({ path: `${out}/01-intro.png` })
await page.waitForFunction(() => window.__gatta.shots.store.getState().game.step === 'ready', null, { timeout: 15000 })
await page.waitForTimeout(1500)
await page.mouse.move(640, 300)
await page.screenshot({ path: `${out}/02-ready.png` })
const info = await page.evaluate(() => {
  const w = window.__gatta
  const V = w.camera.position.constructor
  const p = new V(0, 3.05, -78.425).project(w.camera)
  return { hoop: [(p.x + 1) / 2 * innerWidth, (1 - p.y) / 2 * innerHeight], cam: w.camera.position.toArray(), clip: w.shots.avatar.clip, t: w.shots.avatar.clipTime }
})
console.log(JSON.stringify(info))
for (let i = 0; i < 5; i++) {
  await page.waitForFunction(() => window.__gatta.shots.store.getState().game.step === 'ready', null, { timeout: 20000 })
  await page.waitForTimeout(900)
  const h = await page.evaluate(() => { const w = window.__gatta; const V = w.camera.position.constructor; const p = new V(0, 3.05, -78.425).project(w.camera); return [(p.x + 1) / 2 * innerWidth, (1 - p.y) / 2 * innerHeight] })
  await page.mouse.move(h[0], h[1])
  // hold ~0.78 s (the middle of the perfect zone); the capture of the gauge is taken on shot 0 only
  await page.mouse.down()
  if (i === 0) {
    await page.waitForTimeout(300)
    await page.screenshot({ path: `${out}/s${i}-a-charging.png` })
    await page.mouse.up()
    await page.waitForFunction(() => window.__gatta.shots.store.getState().game.step === 'flight')
  } else {
    await page.waitForTimeout(HOLD)
    await page.mouse.up()
  }
  await page.waitForTimeout(380)
  await page.screenshot({ path: `${out}/s${i}-b-release.png` })
  await page.waitForTimeout(450)
  await page.screenshot({ path: `${out}/s${i}-c-flight.png` })
  await page.waitForFunction(() => window.__gatta.shots.store.getState().game.step !== 'flight', null, { timeout: 20000 })
  await page.waitForTimeout(250)
  await page.screenshot({ path: `${out}/s${i}-d-feedback.png` })
  console.log('shot', i, JSON.stringify(await page.evaluate(() => { const g = window.__gatta.shots.store.getState().game; return { step: g.step, score: g.score, fb: g.feedback, gauge: g.lastGauge } })))
}
await page.waitForFunction(() => window.__gatta.shots.store.getState().game.step === 'done', null, { timeout: 20000 })
await page.waitForTimeout(600)
await page.screenshot({ path: `${out}/06-result.png` })
await page.keyboard.press('Escape')
await page.waitForTimeout(1800)
await page.screenshot({ path: `${out}/07-back.png` })
console.log('after', JSON.stringify(await page.evaluate(() => ({ ballMode: window.__gatta.shots.runtime.ballMode, pos: window.__gatta.playerState.position, cam: window.__gatta.shots.camera.active }))))
console.log('errors', JSON.stringify(errors))
await browser.close()
