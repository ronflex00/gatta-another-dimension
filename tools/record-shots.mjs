// Records a 5 SHOTS round in game (GPU, video) and samples the legs every rendered frame: hip, knee
// and ankle of each leg, the root, the clip and its time, the game step and the foot-lock state.
//   RAW=<samples.json> [VIEW=profile] node tools/record-shots.mjs <label> [baseUrl] [outDir]
// VIEW=profile moves the shooting camera to the shooter's right side, level with the hips, for each spot.
// Prints, per shot, the worst frame: foot height over the knee, knee angle, knee bent backward.
import { mkdirSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from '@playwright/test'

const [label = 'shots', base = 'http://127.0.0.1:5173', out = 'docs/screenshots/phase-6/avatar-tir'] = process.argv.slice(2)
mkdirSync(out, { recursive: true })
const tmp = join(out, `.video-${label}`)
const browser = await chromium.launch({ args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=vulkan', '--enable-features=Vulkan'] })
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, recordVideo: { dir: tmp, size: { width: 1280, height: 720 } } })
const page = await ctx.newPage()
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
await page.addInitScript(() => localStorage.setItem('gatta.quality.v1', 'high'))
await page.goto(`${base}/?debug`)
await page.getByRole('button', { name: /explorer le quartier/i }).click()
await page.waitForFunction(() => window.__gatta?.renderer.info.render.calls > 0 && window.__gatta.playerState.grounded && window.__gatta.scene.getObjectByName('GattaAvatar'), null, { timeout: 90000 })
await page.waitForFunction(() => !!window.__gatta.shots.avatar.hand, null, { timeout: 60000 })

await page.evaluate(() => {
  const g = window.__gatta
  const avatar = g.scene.getObjectByName('GattaAvatar')
  const find = (n) => avatar.getObjectByName(n)
  const names = ['UpperLeg_L', 'LowerLeg_L', 'Foot_L', 'UpperLeg_R', 'LowerLeg_R', 'Foot_R', 'Hips']
  const bones = names.map(find)
  const v = (o) => { const p = o.getWorldPosition(o.position.clone()); return [+p.x.toFixed(4), +p.y.toFixed(4), +p.z.toFixed(4)] }
  window.__samples = []
  window.__shot = -1
  const tick = (t) => {
    const s = g.shots.store.getState().game
    window.__samples.push({
      t, shot: window.__shot, step: s.step, yaw: g.playerState.lockYaw, clip: g.shots.avatar.clip, clipTime: g.shots.avatar.clipTime,
      root: v(avatar), b: Object.fromEntries(names.map((n, i) => [n, v(bones[i])])),
      lock: avatar.userData.footLock?.map((x) => x && { ...x }),
    })
    requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
})

const ball = await page.evaluate(() => window.__gatta.zones.find((z) => z.id === 'ball'))
await page.evaluate(([x, z]) => window.__gatta.playerState.body.setTranslation({ x, y: 0.3, z }, true), [ball.x, ball.z])
await page.waitForTimeout(1200)
await page.keyboard.press('KeyE')
await page.waitForFunction(() => window.__gatta.shots.store.getState().game.step === 'ready', null, { timeout: 15000 })
for (let i = 0; i < 5; i++) {
  await page.waitForFunction(() => window.__gatta.shots.store.getState().game.step === 'ready', null, { timeout: 20000 })
  await page.evaluate((k) => { window.__shot = k }, i)
  if (process.env.VIEW === 'profile') {
    await page.evaluate(() => {
      const g = window.__gatta, p = g.playerState.position, yaw = g.playerState.lockYaw ?? 0
      const fx = Math.sin(yaw), fz = Math.cos(yaw) // the shooter's forward; their right is (-fz, fx)
      g.shots.camera.pos.set(p.x - fz * 3.6 + fx * 0.3, p.y + 1.0, p.z + fx * 3.6 + fz * 0.3)
      g.shots.camera.look.set(p.x + fx * 0.3, p.y + 0.95, p.z + fz * 0.3)
    })
  }
  await page.waitForTimeout(700)
  const h = await page.evaluate(() => { const w = window.__gatta; const V = w.camera.position.constructor; const p = new V(0, 3.05, -78.425).project(w.camera); return [(p.x + 1) / 2 * innerWidth, (1 - p.y) / 2 * innerHeight] })
  await page.mouse.move(h[0], h[1])
  await page.mouse.down()
  await page.waitForTimeout(780)
  await page.mouse.up()
  await page.waitForFunction(() => window.__gatta.shots.store.getState().game.step !== 'flight', null, { timeout: 20000 })
  await page.waitForTimeout(1600) // the follow-through, the landing and the celebration or the miss
}
await page.evaluate(() => { window.__shot = -1 })
await page.waitForTimeout(800)
const samples = await page.evaluate(() => window.__samples)
await ctx.close()
await browser.close()
const vids = readdirSync(tmp).filter((f) => f.endsWith('.webm'))
if (vids[0]) renameSync(join(tmp, vids[0]), join(out, `${label}.webm`))
rmSync(tmp, { recursive: true, force: true })
if (process.env.RAW) writeFileSync(process.env.RAW, JSON.stringify(samples))

// leg checks, per shot: foot above its knee, knee angle (hip-knee-ankle), knee bent backward
const sub = (a, b) => a.map((x, i) => x - b[i])
const dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0)
const len = (a) => Math.sqrt(dot(a, a))
const report = {}
let prevRoot = null
for (const s of samples) {
  // the frame the shooter is placed on a spot: the new heading is set, the body turns the frame after
  const jumped = prevRoot && Math.hypot(s.root[0] - prevRoot[0], s.root[2] - prevRoot[2]) > 0.5
  prevRoot = s.root
  if (s.shot < 0 || jumped || s.clipTime < 0) continue
  const r = (report[s.shot] ??= { frames: 0, footOverKnee: -9, minKneeAngle: 180, backward: 0, worst: null })
  r.frames++
  for (const side of ['L', 'R']) {
    const hip = s.b[`UpperLeg_${side}`], knee = s.b[`LowerLeg_${side}`], foot = s.b[`Foot_${side}`]
    const u = sub(hip, knee), w = sub(foot, knee)
    const ang = (Math.acos(Math.max(-1, Math.min(1, dot(u, w) / (len(u) * len(w))))) * 180) / Math.PI
    // the knee must sit in front of the hip-ankle line, front being the pelvis's forward (root yaw
    // unknown here: use the direction from the hips to the knees' mean, which a backward knee flips)
    const f = [Math.sin(s.yaw ?? 0), 0, Math.cos(s.yaw ?? 0)]
    const axis = sub(foot, hip), a = len(axis), hk = sub(knee, hip)
    const along = dot(hk, axis) / (a * a)
    const off = hk.map((x, i) => x - axis[i] * along)
    if (dot(off, f) < -0.005) r.backward++
    const over = foot[1] - knee[1]
    if (over > r.footOverKnee) { r.footOverKnee = +over.toFixed(3); r.worst = { side, clip: s.clip, clipTime: s.clipTime, step: s.step, lock: s.lock } }
    r.minKneeAngle = Math.min(r.minKneeAngle, +ang.toFixed(1))
  }
}
writeFileSync(join(out, `${label}-metrics.json`), JSON.stringify({ report, errors }, null, 2))
console.log(JSON.stringify({ report, errors }, null, 2))
