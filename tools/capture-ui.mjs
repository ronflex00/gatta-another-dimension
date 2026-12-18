// Captures every UI screen of the game for before/after comparisons (GPU Chromium, against a running server):
// intro, HUD with a prompt, pause, in-game section overlays, the recruiter section screens, the 5 SHOTS HUD.
//   node tools/capture-ui.mjs [baseUrl] [outDir] [prefix]      env ONLY=intro,pause,… limits the groups
import { mkdirSync } from 'node:fs'
import { chromium } from '@playwright/test'

const [base = 'http://127.0.0.1:5173', out = 'docs/screenshots/phase-6/ui', prefix = ''] = process.argv.slice(2)
const only = process.env.ONLY?.split(',')
const want = (g) => !only || only.includes(g)
mkdirSync(out, { recursive: true })
const browser = await chromium.launch({ args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=vulkan', '--enable-features=Vulkan'] })
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
await page.addInitScript(() => localStorage.setItem('gatta.quality.v1', 'high'))
const shot = (name) => page.screenshot({ path: `${out}/${prefix ? `${prefix}-` : ''}${name}.png` })
const IDS = { 'Présentation': 'about', 'Parcours': 'journey', 'Projets': 'projects', 'Expériences': 'experience', 'Formation': 'education', 'Compétences': 'skills', 'Loisirs': 'hobbies', 'CV & Contact': 'contact' }

await page.goto(`${base}/?debug`)
await page.waitForTimeout(1200)
if (want('intro')) await shot('intro')

if (want('recruiter')) {
  await page.getByRole('button', { name: /mode recruteur/i }).first().click()
  await page.waitForTimeout(900)
  // the number keys follow the menu's order, read from the page
  const SECTIONS = (await page.getByRole('navigation', { name: /sections/i }).getByRole('button').allTextContents()).map((t) => IDS[t.replace(/^\d+/, '')])
  for (let i = 0; i < SECTIONS.length; i++) {
    if (SECTIONS[i] === 'projects') continue
    await page.keyboard.press(String(i + 1))
    await page.waitForTimeout(1100)
    await shot(`recruteur-${SECTIONS[i]}`)
  }
  await page.keyboard.press('Escape')
  await page.waitForTimeout(700)
  await page.getByRole('button', { name: /^accueil$/i }).click()
  await page.waitForTimeout(800)
}

if (want('hud') || want('pause') || want('overlay') || want('shots')) {
  await page.getByRole('button', { name: /explorer le quartier/i }).click()
  await page.waitForFunction(() => window.__gatta?.renderer.info.render.calls > 0 && window.__gatta.playerState.grounded, null, { timeout: 90000 })
  await page.waitForTimeout(1500)
  const zones = await page.evaluate(() => window.__gatta.zones.map((z) => ({ id: z.id, x: z.x, z: z.z })))
  const goTo = async (id) => {
    const z = zones.find((q) => q.id === id)
    await page.evaluate(([x, zz]) => window.__gatta.playerState.body.setTranslation({ x, y: 0.4, z: zz }, true), [z.x, z.z])
    await page.waitForTimeout(1300)
  }
  if (want('hud')) {
    await goTo('about')
    await shot('hud-prompt')
  }
  if (want('overlay')) {
    for (const id of ['about', 'experience', 'skills', 'contact']) {
      await goTo(id)
      await page.keyboard.press('KeyE')
      await page.waitForTimeout(900)
      await shot(`jeu-${id}`)
      await page.keyboard.press('Escape')
      await page.waitForTimeout(700)
    }
  }
  if (want('pause')) {
    await page.keyboard.press('Escape')
    await page.waitForTimeout(800)
    await shot('pause')
    await page.keyboard.press('Escape')
    await page.waitForTimeout(600)
  }
  if (want('shots')) {
    await page.waitForFunction(() => !!window.__gatta.shots.avatar.hand, null, { timeout: 60000 })
    await goTo('ball')
    await page.keyboard.press('KeyE')
    await page.waitForTimeout(600)
    await shot('tirs-intro')
    await page.waitForFunction(() => window.__gatta.shots.store.getState().game.step === 'ready', null, { timeout: 15000 })
    await page.waitForTimeout(900)
    await page.mouse.move(720, 300)
    await page.mouse.down()
    await page.waitForTimeout(420)
    await shot('tirs-jauge')
    await page.mouse.up()
    await page.waitForFunction(() => window.__gatta.shots.store.getState().game.step !== 'flight' && window.__gatta.shots.store.getState().game.step !== 'ready', null, { timeout: 20000 })
    await page.waitForTimeout(250)
    await shot('tirs-retour')
    for (let i = 1; i < 5; i++) {
      await page.waitForFunction(() => window.__gatta.shots.store.getState().game.step === 'ready', null, { timeout: 20000 })
      await page.waitForTimeout(500)
      await page.mouse.down(); await page.waitForTimeout(780); await page.mouse.up()
    }
    await page.waitForFunction(() => window.__gatta.shots.store.getState().game.step === 'done', null, { timeout: 30000 })
    await page.waitForTimeout(900)
    await shot('tirs-resultat')
  }
}
console.log(JSON.stringify({ out, errors }))
await browser.close()
