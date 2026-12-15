import { expect, test, type Page } from '@playwright/test'
import { pinQuality } from './pinQuality'

pinQuality()

const SHOTS = 'docs/screenshots/phase-5'

type V3 = { x: number; y: number; z: number; toArray(): number[] }
type Gatta = {
  renderer: { info: { render: { calls: number; triangles: number } } }
  scene: { getObjectByName(n: string): { position: V3 } | undefined }
  camera: { position: V3 & { constructor: new (x: number, y: number, z: number) => { project(c: unknown): { x: number; y: number } } } }
  playerState: { grounded: boolean; position: V3; body: { setTranslation(v: object, w: boolean): void } }
  zones: { id: string; x: number; z: number }[]
  shots: {
    runtime: { ballMode: string }
    avatar: { hand: unknown; clip: string | null }
    camera: { active: boolean }
    store: { getState(): { game: { step: string; score: number; shotsLeft: number; results: { made: boolean }[] } } }
  }
}
const g = () => (window as unknown as { __gatta: Gatta }).__gatta

async function step(page: Page) {
  return page.evaluate(() => (window as unknown as { __gatta: Gatta }).__gatta.shots.store.getState().game.step)
}

async function waitStep(page: Page, s: string, timeout = 30_000) {
  await page.waitForFunction((want) => (window as unknown as { __gatta: Gatta }).__gatta.shots.store.getState().game.step === want, s, { timeout })
}

/** Screen position of the rim centre, where the player aims. */
async function hoopOnScreen(page: Page) {
  return page.evaluate(() => {
    const w = (window as unknown as { __gatta: Gatta }).__gatta
    const p = new w.camera.position.constructor(0, 3.05, -78.425).project(w.camera)
    return { x: ((p.x + 1) / 2) * innerWidth, y: ((1 - p.y) / 2) * innerHeight }
  })
}

test('phase 5: 5 SHOTS — enter, five shots, result, replay, Escape back to town, no console error', async ({ page }) => {
  test.setTimeout(240_000)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })

  await page.goto('/?debug')
  await page.evaluate(() => localStorage.removeItem('gatta.5shots.v1'))
  await page.getByRole('button', { name: /explorer le quartier/i }).click()
  await page.waitForFunction(() => {
    const w = (window as unknown as { __gatta?: Gatta }).__gatta
    return !!w && w.renderer.info.render.calls > 0 && w.playerState.grounded && !!w.shots.avatar.hand
  }, null, { timeout: 60_000 })

  // walk up to the ball and press E: the GSAP intro, the shooting camera, "Échap pour quitter"
  const ball = await page.evaluate(() => (window as unknown as { __gatta: Gatta }).__gatta.zones.find((z) => z.id === 'ball')!)
  await page.evaluate(([x, z]) => (window as unknown as { __gatta: Gatta }).__gatta.playerState.body.setTranslation({ x, y: 0.3, z }, true), [ball.x, ball.z])
  await expect(page.getByRole('status').filter({ hasText: /ballon/i })).toBeVisible({ timeout: 5000 })
  await page.keyboard.press('KeyE')
  await expect(page.getByText(/échap pour quitter/i)).toBeVisible()
  await page.screenshot({ path: `${SHOTS}/e2e-intro.png` })
  expect(await page.evaluate(() => (window as unknown as { __gatta: Gatta }).__gatta.shots.camera.active)).toBe(true)
  await waitStep(page, 'ready')
  await expect(page.getByRole('meter', { name: /puissance/i })).toBeVisible()
  expect(await page.evaluate(() => (window as unknown as { __gatta: Gatta }).__gatta.shots.avatar.clip)).toBe('Dribble')

  // five shots: aim at the rim, hold ~0.78 s (the middle of the perfect zone), release
  let perf = { calls: 0, fps: 0 }
  for (let i = 0; i < 5; i++) {
    await waitStep(page, 'ready')
    await page.waitForTimeout(600)
    const h = await hoopOnScreen(page)
    await page.mouse.move(h.x, h.y)
    await page.mouse.down()
    await page.waitForTimeout(780)
    await page.mouse.up()
    await waitStep(page, 'flight', 5000)
    if (i === 0) {
      // in active play: draw calls and frame rate while the ball flies
      perf = await page.evaluate(async () => {
        const w = (window as unknown as { __gatta: Gatta }).__gatta
        const t0 = performance.now()
        let frames = 0
        await new Promise<void>((done) => {
          const tick = () => { frames++; if (performance.now() - t0 < 1500) requestAnimationFrame(tick); else done() }
          requestAnimationFrame(tick)
        })
        return { calls: w.renderer.info.render.calls, fps: Math.round((frames * 1000) / (performance.now() - t0)) }
      })
    }
    await waitStep(page, 'feedback', 20_000)
    await expect(page.getByRole('status').filter({ hasText: /swish|panier|raté/i })).toBeVisible()
    if (i === 0) await page.screenshot({ path: `${SHOTS}/e2e-feedback.png` })
  }
  console.log('5 SHOTS in play', JSON.stringify(perf))
  expect(perf.calls).toBeLessThan(160)

  // the result: final score, best score saved, replay and back to town
  await waitStep(page, 'done')
  const result = page.getByRole('dialog', { name: /résultat/i })
  await expect(result).toBeVisible()
  await expect(result).toContainText(/record/i)
  await page.screenshot({ path: `${SHOTS}/e2e-result.png` })
  const played = await page.evaluate(() => (window as unknown as { __gatta: Gatta }).__gatta.shots.store.getState().game)
  expect(played.results).toHaveLength(5)
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('gatta.5shots.v1') ?? 'null'))
  if (played.score > 0) expect(saved).toEqual({ v: 1, best: played.score })

  await page.getByRole('button', { name: /rejouer/i }).click()
  await waitStep(page, 'ready')
  await expect(page.getByLabel('Tirs restants')).toHaveText('5')
  await expect(page.getByLabel('Score')).toHaveText('0')

  // Escape: back in town, normal camera and controls, the ball back on its rack
  await page.keyboard.press('Escape')
  await expect(page.getByText(/échap pour quitter/i)).toHaveCount(0)
  await expect(page.getByRole('status').filter({ hasText: /ballon/i })).toBeVisible({ timeout: 5000 })
  const back = await page.evaluate(() => {
    const w = (window as unknown as { __gatta: Gatta }).__gatta
    return {
      mode: w.shots.runtime.ballMode,
      cam: w.shots.camera.active,
      clip: w.shots.avatar.clip,
      ball: w.scene.getObjectByName('court-ball')!.position.toArray(),
    }
  })
  expect(back).toEqual({ mode: 'rack', cam: false, clip: null, ball: [0, 0.87, -70.6].map((v) => expect.closeTo(v, 3)) })
  const before = await page.evaluate(() => (window as unknown as { __gatta: Gatta }).__gatta.playerState.position.z)
  await page.keyboard.down('KeyS')
  await page.waitForTimeout(700)
  await page.keyboard.up('KeyS')
  const after = await page.evaluate(() => (window as unknown as { __gatta: Gatta }).__gatta.playerState.position.z)
  expect(Math.abs(after - before)).toBeGreaterThan(0.3)
  expect(await step(page)).toBeDefined()
  await page.screenshot({ path: `${SHOTS}/e2e-back-in-town.png` })

  expect(errors).toEqual([])
})

test.describe('low quality', () => {
  pinQuality('low')
  test('keeps two floodlights and a smaller shadow map', async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.goto('/?debug')
    await page.getByRole('button', { name: /explorer le quartier/i }).click()
    await page.waitForFunction(() => {
      const w = (window as unknown as { __gatta?: Gatta }).__gatta
      return !!w && w.renderer.info.render.calls > 0 && w.playerState.grounded
    }, null, { timeout: 60_000 })
    const lights = await page.evaluate(() => {
      const w = (window as unknown as { __gatta: { scene: { traverse(f: (o: object) => void): void } } }).__gatta
      const spots: boolean[] = []
      let shadow = 0
      w.scene.traverse((o) => {
        const l = o as unknown as { isSpotLight?: boolean; isDirectionalLight?: boolean; visible: boolean; shadow?: { mapSize: { x: number } } }
        if (l.isSpotLight) spots.push(l.visible)
        if (l.isDirectionalLight) shadow = l.shadow!.mapSize.x
      })
      return { spots, shadow }
    })
    expect(lights.spots).toHaveLength(4)
    expect(lights.spots.filter(Boolean)).toHaveLength(2)
    expect(lights.shadow).toBe(1024)
    expect(errors).toEqual([])
  })
})
