// Feet on the real ground, in game: stands the avatar idle at several places of the district and measures,
// over a few seconds, the gap between the real sneaker sole (the lowest skinned vertices of the sole mesh,
// heel and front) and the visible floor right under them (a ray against the world's meshes, avatar excluded).
//   node tools/measure-feet-ingame.mjs [outJson] [candidate.glb] [baseUrl]
// Env: ONLY=id,id limits the places; SHOTS=dir saves a low side close-up of the feet at each place;
// NOFIX=1 turns the visible-floor lookup off (playerState.surfaceAt), to reproduce the soles sinking.
// Positive gap: the sole hovers; negative: it sinks into the floor (m).
import { readFileSync, writeFileSync } from 'node:fs'
import { chromium } from '@playwright/test'
import { soleGaps } from '../e2e/soleGap.ts'

const [out, glb, base = 'http://127.0.0.1:5173'] = process.argv.slice(2)
const browser = await chromium.launch({ args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=vulkan', '--enable-features=Vulkan'] })
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
const only = process.env.ONLY?.split(',')
if (glb) {
  const body = readFileSync(glb)
  await page.route('**/models/gatta-avatar.glb', (route) => route.fulfill({ status: 200, contentType: 'model/gltf-binary', body }))
}
await page.addInitScript(() => localStorage.setItem('gatta.quality.v1', 'high'))
await page.goto(`${base}/?debug`)
await page.getByRole('button', { name: /explorer le quartier/i }).click()
await page.waitForFunction(() => window.__gatta?.renderer.info.render.calls > 0 && window.__gatta.playerState.grounded && window.__gatta.scene.getObjectByName('GattaAvatar'), null, { timeout: 90000 })
await page.waitForTimeout(1500)

// the places: where the game starts, every interaction ring (the yellow markings), a street, the court
const places = await page.evaluate(() => {
  const g = window.__gatta, p = g.playerState.position
  return [{ id: 'spawn', x: p.x, z: p.z }, ...g.zones.map((z) => ({ id: z.id, x: z.x, z: z.z })), { id: 'main-street', x: 0, z: -40 }, { id: 'court', x: 4, z: -72 },
    { id: 'emblem', x: 0, z: -2 }, { id: 'emblem-edge', x: 0.62, z: -2 }, { id: 'court-paint', x: 0, z: -76 }, { id: 'crosswalk', x: 0, z: -17.5 }]
})

// the game exposes three's Raycaster on its debug object (Game.tsx)
const hasRay = await page.evaluate(() => !!window.__gatta.Raycaster)
if (process.env.NOFIX) await page.evaluate(() => { window.__gatta.playerState.surfaceAt = () => -Infinity })
if (!hasRay) {
  console.error('window.__gatta.Raycaster missing: the game exposes it in debug builds (Game.tsx)')
  process.exit(1)
}

const measure = async () => {
  const res = await page.evaluate(soleGaps)
  const root = await page.evaluate(() => window.__gatta.scene.getObjectByName('GattaAvatar').getWorldPosition(window.__gatta.camera.position.clone()).y)
  const out = {}
  for (const [k, r] of Object.entries(res ?? {})) out[k] = r && { gap: +r.gap.toFixed(4), floor: +r.floor.toFixed(4), on: 'floor' }
  return { root: +root.toFixed(4), res: out }
}

const report = []
for (const pl of places.filter((p) => !only || only.includes(p.id))) {
  await page.evaluate(([x, z]) => window.__gatta.playerState.body.setTranslation({ x, y: 0.6, z }, true), [pl.x, pl.z])
  await page.waitForTimeout(2500) // land, settle, the idle weight shift
  const frames = []
  for (let i = 0; i < 12; i++) { frames.push(await measure()); await page.waitForTimeout(250) }
  const parts = Object.keys(frames[0].res)
  const row = { place: pl.id, root: frames[0].root, parts: {} }
  for (const k of parts) {
    const gaps = frames.map((f) => f.res[k]?.gap).filter((x) => x !== undefined)
    row.parts[k] = { min: Math.min(...gaps), max: Math.max(...gaps), floor: frames[0].res[k]?.floor, on: frames[0].res[k]?.on }
  }
  report.push(row)
  if (process.env.SHOTS) {
    // a second camera, low and to the side of the feet, rendered once into the game's canvas and read back
    const png = await page.evaluate(() => {
      const g = window.__gatta, a = g.scene.getObjectByName('GattaAvatar'), p = a.getWorldPosition(g.camera.position.clone())
      const cam = g.camera.clone(); cam.fov = 28; cam.aspect = 16 / 9; cam.updateProjectionMatrix()
      const yaw = a.getWorldQuaternion(g.camera.quaternion.clone())
      const side = new p.constructor(1, 0, 0.35).applyQuaternion(yaw).setY(0).normalize()
      cam.position.copy(p).addScaledVector(side, 1.15).setY(p.y + 0.16)
      cam.lookAt(p.x, p.y + 0.06, p.z)
      g.renderer.render(g.scene, cam)
      return g.renderer.domElement.toDataURL('image/png')
    })
    writeFileSync(`${process.env.SHOTS}/${process.env.NOFIX ? 'avant' : 'apres'}-${pl.id}.png`, Buffer.from(png.split(',')[1], 'base64'))
  }
  console.log(pl.id.padEnd(14), 'root', row.root, Object.entries(row.parts).map(([k, p]) => `${k} ${(p.min * 100).toFixed(1)}..${(p.max * 100).toFixed(1)}cm on floor@${p.floor}`).join(' | '))
}
if (out) writeFileSync(out, JSON.stringify({ report, errors }, null, 2))
if (errors.length) console.log('errors', errors)
await browser.close()
