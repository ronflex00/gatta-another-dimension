// Idle diagnostic: the avatar stands untouched (no key, no mouse) at a few places and every rendered frame
// is recorded: physics capsule, interpolated root, velocity, each sole's lowest point, the foot lock
// state, the floor read under each foot, the body rise, the blend weights.
//   node tools/record-idle.mjs <label> [baseUrl] [outDir]
//   env SECONDS (default 20), ONLY=place,disc,court, VIDEO=1 (films a fixed shot on the feet),
//   WALK=ms (walk forward, then let go of every key, before the idle), RUN=1 (run instead),
//   THROTTLE=n (CPU slowdown: an uneven frame rate), FPS=n (render every n Hz: requestAnimationFrame capped)
// Output: <outDir>/<label>-idle.json (+ <label>-idle-<place>.webm with VIDEO=1)
import { mkdirSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from '@playwright/test'

const [label = 'run', base = 'http://127.0.0.1:5173', out = 'docs/screenshots/phase-6/avatar-idle'] = process.argv.slice(2)
const SECONDS = Number(process.env.SECONDS ?? 20)
const PLACES = [
  { id: 'place', x: 6, z: 6, yaw: 0.9 },
  { id: 'disc', x: 0, z: -2, yaw: 0.9 },
  { id: 'court', x: 4, z: -72, yaw: 0.9 },
].filter((p) => !process.env.ONLY || process.env.ONLY.split(',').includes(p.id))
mkdirSync(out, { recursive: true })
const video = process.env.VIDEO === '1'

const browser = await chromium.launch({ args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=vulkan', '--enable-features=Vulkan'] })
const result = {}
for (const place of PLACES) {
  const tmp = join(out, `.video-${label}-${place.id}`)
  const videoT0 = Date.now() // the video starts with the context
  let camAt = null
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, ...(video ? { recordVideo: { dir: tmp, size: { width: 1280, height: 720 } } } : {}) })
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  await page.addInitScript(() => localStorage.setItem('gatta.quality.v1', 'high'))
  await page.goto(`${base}/?debug`)
  await page.getByRole('button', { name: /explorer le quartier/i }).click()
  await page.waitForFunction(() => window.__gatta?.renderer.info.render.calls > 0 && window.__gatta.playerState.grounded && window.__gatta.scene.getObjectByName('GattaAvatar')?.userData.feet, null, { timeout: 90000 })
  await page.evaluate(([x, z, yaw]) => {
    const g = window.__gatta
    g.playerState.body.setTranslation({ x, y: 0.4, z }, true)
    // a low fixed shot on the feet, from the side
    Object.assign(g.orbit, { yaw, pitch: 0.05, distance: 2.2 })
  }, [place.x, place.z, place.yaw])
  await page.waitForTimeout(2500) // land and settle
  if (process.env.THROTTLE) {
    const cdp = await ctx.newCDPSession(page)
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.THROTTLE) })
  }
  if (process.env.WALK) {
    // walk away from the camera, stop, and let go of everything: the real way a player comes to rest
    await page.mouse.move(640, 360)
    if (process.env.RUN) await page.keyboard.down('ShiftLeft')
    await page.keyboard.down('KeyW')
    await page.waitForTimeout(Number(process.env.WALK))
    await page.keyboard.up('KeyW')
    if (process.env.RUN) await page.keyboard.up('ShiftLeft')
  }

  await page.evaluate(() => {
    const g = window.__gatta
    const av = g.scene.getObjectByName('GattaAvatar')
    const bones = [g.scene.getObjectByName('Foot_L'), g.scene.getObjectByName('Foot_R')]
    const hips = g.scene.getObjectByName('Hips'), head = g.scene.getObjectByName('Head')
    const probes = av.userData.soleProbes ?? (() => { let o = null; av.traverse((n) => { o ??= n.userData.soleProbes ?? null }); return o })()
    const pr = probes.map((ps, k) => ps.map((a) => bones[k].position.clone().fromArray(a)))
    const tmp = bones[0].position.clone()
    const r4 = (n) => +n.toFixed(5)
    const vec = (p) => [r4(p.x), r4(p.y), r4(p.z)]
    window.__idle = []
    const t0 = performance.now()
    const tick = () => {
      const f = av.userData.feet
      const body = g.playerState.body.translation()
      const root = av.getWorldPosition(tmp.clone())
      const soles = pr.map((ps, k) => ps.map((q) => vec(q.clone().applyMatrix4(bones[k].matrixWorld))))
      window.__idle.push({
        t: +((performance.now() - t0) / 1000).toFixed(4), body: vec(body), root: vec(root),
        hips: vec(hips.getWorldPosition(tmp.clone())), head: vec(head.getWorldPosition(tmp.clone())),
        vel: [r4(g.playerState.velocity.x), r4(g.playerState.velocity.z)], speed: r4(g.playerState.speed),
        soles, lock: av.userData.footLock?.map((x) => x && { ...x }),
        rise: r4(f.rise), riseTarget: r4(f.riseTarget), floors: f.floors.map(r4), physicsY: r4(f.physicsY), drop: r4(f.drop),
        idleW: r4(f.idleW), walkW: r4(f.walkW), runW: r4(f.runW), targets: f.targets.map((a) => a.map(r4)),
      })
      if (!window.__idleStop) requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  })
  if (video) {
    // a fixed shot, low and close on the feet, placed once just after the stop: any creep shows on screen
    await page.waitForTimeout(1200)
    await page.evaluate(() => {
      const g = window.__gatta
      const av = g.scene.getObjectByName('GattaAvatar')
      const at = av.getWorldPosition(g.camera.position.clone())
      const side = g.camera.position.clone().set(1, 0, 0).applyQuaternion(av.getWorldQuaternion(g.camera.quaternion.clone()))
      const eye = at.clone().addScaledVector(side, 1.15).add(side.clone().set(0, 0.32, 0))
      const look = at.clone().add(side.clone().set(0, 0.12, 0))
      g.scene.onBeforeRender = (_r, _s, cam) => {
        cam.position.copy(eye)
        cam.lookAt(look)
        cam.updateMatrixWorld()
      }
    })
    camAt = (Date.now() - videoT0) / 1000
  }
  await page.waitForTimeout(SECONDS * 1000)
  const samples = await page.evaluate(() => { window.__idleStop = true; return window.__idle })
  result[place.id] = { place, samples, errors, camAt }
  await ctx.close()
  if (video) {
    const f = readdirSync(tmp).find((n) => n.endsWith('.webm'))
    if (f) renameSync(join(tmp, f), join(out, `${label}-idle-${place.id}.webm`))
    console.log(`video ${label}-idle-${place.id}.webm: fixed shot from ${camAt?.toFixed(2)} s`)
    rmSync(tmp, { recursive: true, force: true })
  }
  // summary
  const first = samples[0], last = samples.at(-1)
  const range = (sel) => { const v = samples.map(sel); return Math.max(...v) - Math.min(...v) }
  const lows = [0, 1].map((k) => (s) => Math.min(s.soles[k][0][1], s.soles[k][1][1]))
  const unlocks = [0, 1].map((k) => samples.filter((s, i) => i > 0 && samples[i - 1].lock?.[k]?.locked && !s.lock?.[k]?.locked).length)
  const steps = [0, 1].map((k) => samples.filter((s, i) => i > 0 && !samples[i - 1].lock?.[k]?.step && s.lock?.[k]?.step).length)
  console.log(place.id, JSON.stringify({
    frames: samples.length,
    bodyDrift_mm: +(Math.hypot(last.body[0] - first.body[0], last.body[2] - first.body[2]) * 1000).toFixed(3),
    bodyRangeY_mm: +(range((s) => s.body[1]) * 1000).toFixed(3),
    rootRangeXZ_mm: +(Math.hypot(range((s) => s.root[0]), range((s) => s.root[2])) * 1000).toFixed(3),
    rootRangeY_mm: +(range((s) => s.root[1]) * 1000).toFixed(3),
    soleRange_mm: lows.map((f) => +(range(f) * 1000).toFixed(2)),
    floorsRange_mm: [0, 1].map((k) => +(range((s) => s.floors[k]) * 1000).toFixed(2)),
    riseRange_mm: +(range((s) => s.rise) * 1000).toFixed(2),
    maxSpeed: Math.max(...samples.map((s) => s.speed)),
    unlocks, steps, errors: errors.length,
  }))
}
await browser.close()
writeFileSync(join(out, `${label}-idle.json`), JSON.stringify(result))
