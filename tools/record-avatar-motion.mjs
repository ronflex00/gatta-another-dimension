// Films the avatar on a fixed course (idle, start, walk, stop, run, turns; side, 3/4 and back views)
// and measures foot sliding. Same course before and after a change, for side-by-side videos.
//   node tools/record-avatar-motion.mjs <label> [baseUrl] [outDir]
// Output: <outDir>/<label>.webm, <label>-metrics.json, and a few stills <label>-*.png.
import { mkdirSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from '@playwright/test'

const [label = 'run', base = 'http://127.0.0.1:5173', out = 'docs/screenshots/phase-6/avatar-motion'] = process.argv.slice(2)
mkdirSync(out, { recursive: true })
const tmp = join(out, `.video-${label}`)
const browser = await chromium.launch({ args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=vulkan', '--enable-features=Vulkan'] })
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, recordVideo: { dir: tmp, size: { width: 1280, height: 720 } } })
const page = await ctx.newPage()
const videoT0 = Date.now() // the video starts with the page: courseStart (s) lines two recordings up
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
await page.addInitScript(() => localStorage.setItem('gatta.quality.v1', 'high'))
await page.goto(`${base}/?debug`)
await page.getByRole('button', { name: /explorer le quartier/i }).click()
await page.waitForFunction(() => window.__gatta?.renderer.info.render.calls > 0 && window.__gatta.playerState.grounded && window.__gatta.scene.getObjectByName('GattaAvatar'), null, { timeout: 90000 })

// Frame sampler: feet, hips and head in world space, speed and clip, every rendered frame.
await page.evaluate(() => {
  const g = window.__gatta
  const find = (n) => g.scene.getObjectByName(n)
  const bones = { fl: find('Foot_L'), fr: find('Foot_R'), hips: find('Hips'), head: find('Head') }
  const v = (o) => { const p = o.getWorldPosition(o.position.clone()); return [+p.x.toFixed(4), +p.y.toFixed(4), +p.z.toFixed(4)] }
  // Sole probes: the runtime's (scene.userData.soleProbes), or for an older build heel 5 cm behind /
  // 9.2 cm under the ankle and ball 11 cm ahead / 8.8 cm under, from the bind pose.
  let skinned = null
  g.scene.getObjectByName('GattaAvatar').traverse((o) => { if (!skinned && o.isSkinnedMesh) skinned = o })
  const probes = {}
  // the runtime's own probes when the avatar exposes them (heel and push-off pivot of the real sole)
  let own = null
  g.scene.getObjectByName('GattaAvatar').traverse((o) => { own ??= o.userData.soleProbes ?? null })
  if (own) {
    probes.l = own[0].map((a) => bones.fl.position.clone().fromArray(a))
    probes.r = own[1].map((a) => bones.fr.position.clone().fromArray(a))
  }
  for (const [key, bone] of own ? [] : [['l', bones.fl], ['r', bones.fr]]) {
    const i = skinned.skeleton.bones.indexOf(bone)
    const inv = skinned.skeleton.boneInverses[i]
    const rest = inv.clone().invert()
    const ankle = bone.position.clone().setFromMatrixPosition(rest)
    probes[key] = [[0, -0.092, -0.05], [0, -0.088, 0.11]].map(([x, y, z]) =>
      ankle.clone().add(bone.position.clone().set(x, y, z)).applyMatrix4(inv))
  }
  const sole = (bone, key) => probes[key].map((q) => {
    const p = q.clone().applyMatrix4(bone.matrixWorld)
    return [+p.x.toFixed(4), +p.y.toFixed(4), +p.z.toFixed(4)]
  })
  window.__samples = []
  window.__segment = 'setup'
  const tick = (t) => {
    window.__samples.push({ t, seg: window.__segment, fl: v(bones.fl), fr: v(bones.fr), sl: sole(bones.fl, 'l'), sr: sole(bones.fr, 'r'), root: v(g.scene.getObjectByName('GattaAvatar')), hips: v(bones.hips), head: v(bones.head),
      speed: g.playerState.speed, clip: g.scene.getObjectByName('GattaAvatar').userData.locomotion,
      lock: g.scene.getObjectByName('GattaAvatar').userData.footLock?.map((x) => x && { ...x }) })
    requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
})

const teleport = (x, z, yaw, pitch = 0.18, dist = 4.2) => page.evaluate(([x, z, yaw, pitch, dist]) => {
  const g = window.__gatta
  g.playerState.body.setTranslation({ x, y: 0.4, z }, true)
  Object.assign(g.orbit, { yaw, pitch, distance: dist })
}, [x, z, yaw, pitch, dist])
const segment = (name) => page.evaluate((n) => { window.__segment = n }, name)
const hold = async (keys, ms, name) => {
  await segment(name)
  for (const k of keys) await page.keyboard.down(k)
  await page.waitForTimeout(ms)
  for (const k of [...keys].reverse()) await page.keyboard.up(k)
}
const wait = async (ms, name) => { await segment(name); await page.waitForTimeout(ms) }
const still = (name) => page.screenshot({ path: join(out, `${label}-${name}.png`) })

// Side view: the avatar walks toward -Z down the main street, camera on its right (+X).
const SIDE = Math.PI / 2
// 3/4 front: camera ahead and to the side; S + D moves toward -Z.
const THREE_Q = (3 * Math.PI) / 4

const courseStart = (Date.now() - videoT0) / 1000
await teleport(0, -17, SIDE, 0.12, 4)
await wait(2600, 'idle-side')
await still('idle-side')
await hold(['KeyD'], 2600, 'walk-side')
await wait(1400, 'stop-walk-side')
await teleport(0, -17, SIDE, 0.12, 4.6)
await wait(800, 'pause')
await hold(['ShiftLeft', 'KeyD'], 2200, 'run-side')
await wait(1400, 'stop-run-side')

await teleport(0, -17, THREE_Q, 0.15, 4)
await wait(1600, 'idle-3q')
await still('idle-3q')
await hold(['KeyS', 'KeyD'], 2400, 'walk-3q')
await wait(1200, 'stop-walk-3q')
await teleport(0, -17, THREE_Q, 0.15, 4.6)
await wait(600, 'pause')
await hold(['ShiftLeft', 'KeyS', 'KeyD'], 2000, 'run-3q')
await wait(1200, 'stop-run-3q')

// Back view: camera behind, the avatar walks then runs away down the main street (-Z), where a
// narrow track or knees falling in show the most.
await teleport(0, -17, 0, 0.12, 4.2)
await wait(1400, 'idle-back')
await still('idle-back')
await hold(['KeyW'], 2600, 'walk-back')
await wait(1200, 'stop-walk-back')
await teleport(0, -17, 0, 0.12, 4.6)
await wait(600, 'pause')
await hold(['ShiftLeft', 'KeyW'], 2200, 'run-back')
await wait(1200, 'stop-run-back')

// Turns on the west street (long along X): walk, 90° and 180° turns, then a running U-turn.
await teleport(-22, 0, 0, 0.35, 5.5)
await wait(800, 'pause')
await segment('turns-walk')
await page.keyboard.down('KeyA'); await page.waitForTimeout(1500)
await page.keyboard.up('KeyA'); await page.keyboard.down('KeyW'); await page.waitForTimeout(900)
await page.keyboard.up('KeyW'); await page.keyboard.down('KeyD'); await page.waitForTimeout(1600)
await page.keyboard.up('KeyD')
await segment('turns-run')
await page.keyboard.down('ShiftLeft')
await page.keyboard.down('KeyA'); await page.waitForTimeout(1500)
await page.keyboard.up('KeyA'); await page.keyboard.down('KeyD'); await page.waitForTimeout(1500)
await page.keyboard.up('KeyD'); await page.keyboard.up('ShiftLeft')
await wait(1500, 'stop-turns')

// One shot at the court: pick up the ball (E), dribble, aim at the rim, hold ~0.78 s, release.
const ball = await page.evaluate(() => window.__gatta.zones.find((z) => z.id === 'ball'))
if (ball) {
  await teleport(ball.x, ball.z, 0, 0.2, 4.5)
  await wait(900, 'pause')
  await page.keyboard.press('KeyE')
  const stepIs = (s) => page.waitForFunction((want) => window.__gatta.shots.store.getState().game.step === want, s, { timeout: 30000 })
  await stepIs('ready')
  await wait(1400, 'dribble')
  await still('dribble')
  const h = await page.evaluate(() => {
    const w = window.__gatta
    const p = new w.camera.position.constructor(0, 3.05, -78.425).project(w.camera)
    return { x: ((p.x + 1) / 2) * innerWidth, y: ((1 - p.y) / 2) * innerHeight }
  })
  await page.mouse.move(h.x, h.y)
  await segment('shot')
  await page.mouse.down()
  await page.waitForTimeout(780)
  await page.mouse.up()
  await page.waitForTimeout(250)
  await still('shot')
  await stepIs('feedback').catch(() => {})
  await wait(1500, 'shot-follow')
  await page.keyboard.press('Escape')
}

const samples = await page.evaluate(() => window.__samples)
await ctx.close()
await browser.close()
const vids = readdirSync(tmp).filter((f) => f.endsWith('.webm'))
if (vids[0]) renameSync(join(tmp, vids[0]), join(out, `${label}.webm`))
rmSync(tmp, { recursive: true, force: true })

// Foot sliding, two measures per segment:
// - ankle (kept for before/after comparison with the first recording): horizontal speed of the
//   lower ankle while within 1.5 cm of its lowest point (m/s). It also counts the heel-to-toe roll.
// - sole: each heel / ball probe, while within 1 cm of the segment's lowest sole point, must stay
//   put; we report the drift of each contact (m) like the unit test, plus its speed (m/s).
const report = {}
const bySeg = {}
for (const s of samples) (bySeg[s.seg] ??= []).push(s)
for (const [seg, list] of Object.entries(bySeg)) {
  if (seg === 'setup' || seg === 'pause') continue
  const minY = Math.min(...list.flatMap((s) => [s.fl[1], s.fr[1]]))
  const slips = []
  let bob = [Infinity, -Infinity]
  for (let i = 1; i < list.length; i++) {
    const a = list[i - 1], b = list[i]
    const dt = (b.t - a.t) / 1000
    if (dt <= 0 || dt > 0.1) continue
    bob = [Math.min(bob[0], b.hips[1]), Math.max(bob[1], b.hips[1])]
    for (const k of ['fl', 'fr']) {
      const other = k === 'fl' ? 'fr' : 'fl'
      if (b[k][1] > minY + 0.015 || b[k][1] > b[other][1] + 0.005) continue
      slips.push(Math.hypot(b[k][0] - a[k][0], b[k][2] - a[k][2]) / dt)
    }
  }
  slips.sort((x, y) => x - y)
  const drifts = []
  const soleSpeeds = []
  if (list[0].sl) {
    const tracks = [0, 1].flatMap((j) => [list.map((s) => s.sl[j]), list.map((s) => s.sr[j])])
    const soleMin = Math.min(...tracks.flat().map((p) => p[1]))
    for (const track of tracks) {
      let start = null, worst = 0
      for (let i = 0; i < track.length; i++) {
        const p = track[i]
        if (p[1] < soleMin + 0.01) {
          start ??= p
          worst = Math.max(worst, Math.hypot(p[0] - start[0], p[2] - start[2]))
          const dt = i > 0 ? (list[i].t - list[i - 1].t) / 1000 : 0
          if (i > 0 && dt > 0 && dt < 0.1 && track[i - 1][1] < soleMin + 0.01) {
            soleSpeeds.push(Math.hypot(p[0] - track[i - 1][0], p[2] - track[i - 1][2]) / dt)
          }
        } else if (start) { drifts.push(worst); start = null; worst = 0 }
      }
    }
    drifts.sort((x, y) => x - y)
    soleSpeeds.sort((x, y) => x - y)
  }
  const speeds = list.map((s) => s.speed).sort((x, y) => x - y)
  report[seg] = {
    frames: list.length,
    medianSpeed: +speeds[Math.floor(speeds.length / 2)].toFixed(2),
    clips: [...new Set(list.map((s) => s.clip))].join('→'),
    plantedSlipMean: slips.length ? +(slips.reduce((x, y) => x + y, 0) / slips.length).toFixed(3) : null,
    plantedSlipP90: slips.length ? +slips[Math.floor(slips.length * 0.9)].toFixed(3) : null,
    hipBob: +(bob[1] - bob[0]).toFixed(3),
    soleContacts: drifts.length,
    soleDriftP90: drifts.length ? +drifts[Math.floor(drifts.length * 0.9)].toFixed(3) : null,
    soleDriftMax: drifts.length ? +drifts[drifts.length - 1].toFixed(3) : null,
    soleSlipMean: soleSpeeds.length ? +(soleSpeeds.reduce((x, y) => x + y, 0) / soleSpeeds.length).toFixed(3) : null,
    // lowest sole probe relative to the ground under the avatar (its root): < 0 = sunk into it
    soleLowest: list[0].sl ? +Math.min(...list.map((s) => Math.min(...s.sl.map((p) => p[1]), ...s.sr.map((p) => p[1])) - s.root[1])).toFixed(3) : null,
  }
}
// RAW=<file>: every frame's feet, soles, hips and root (the foot curves: tools/plot-feet.py)
if (process.env.RAW) writeFileSync(process.env.RAW, JSON.stringify(samples))
writeFileSync(join(out, `${label}-metrics.json`), JSON.stringify({ courseStart, report, errors }, null, 2))
console.log(JSON.stringify({ courseStart, report, errors }, null, 2))
