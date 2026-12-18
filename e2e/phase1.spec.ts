import { expect, test, type Page } from '@playwright/test'
import { pinQuality } from './pinQuality'

pinQuality()

const SHOTS = 'docs/screenshots/phase-1'

function trackErrors(page: Page): string[] {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  return errors
}

async function enterWorld(page: Page) {
  await page.goto('/?debug')
  await page.getByRole('button', { name: /explorer le quartier/i }).click()
  await page.waitForFunction(
    () => {
      const g = (window as unknown as { __gatta?: { renderer: { info: { render: { calls: number } } }; playerState: { grounded: boolean } } }).__gatta
      return !!g && g.renderer.info.render.calls > 0 && g.playerState.grounded
    },
    null,
    { timeout: 45_000 },
  )
  await page.waitForTimeout(600)
}

const player = (page: Page) =>
  page.evaluate(() => {
    const g = (window as unknown as { __gatta: { playerState: { position: { x: number; y: number; z: number }; speed: number } } }).__gatta
    return { x: g.playerState.position.x, y: g.playerState.position.y, z: g.playerState.position.z, speed: g.playerState.speed }
  })

test('intro → world → walk, run, interact, pause', async ({ page }) => {
  const errors = trackErrors(page)
  await page.goto('/?debug')
  await expect(page.getByRole('heading', { name: /gatta/i })).toBeVisible()
  await page.waitForTimeout(900)
  await page.screenshot({ path: `${SHOTS}/01-intro.png` })

  await enterWorld(page)
  await page.screenshot({ path: `${SHOTS}/02-world-spawn.png` })

  // Walk forward (W = Z on AZERTY): moves away from the camera, toward -Z.
  const start = await player(page)
  await page.keyboard.down('KeyW')
  await page.waitForTimeout(1200)
  const walking = await player(page)
  await page.screenshot({ path: `${SHOTS}/03-walk.png` })
  await page.keyboard.down('ShiftLeft')
  await page.waitForTimeout(900)
  const running = await player(page)
  await page.screenshot({ path: `${SHOTS}/04-run.png` })
  await page.keyboard.up('ShiftLeft')
  await page.keyboard.up('KeyW')
  expect(walking.z).toBeLessThan(start.z - 1)
  expect(running.speed).toBeGreaterThan(walking.speed + 1)
  expect(Math.abs(walking.y)).toBeLessThan(0.2) // stays on the ground

  // Teleport next to the "projects" landmark, then interact.
  await page.evaluate(() => {
    const g = (window as unknown as { __gatta: { playerState: { body: { setTranslation(v: object, w: boolean): void } }; zones: { id: string; x: number; z: number }[] } }).__gatta
    const z = g.zones.find((zone) => zone.id === 'projects')!
    g.playerState.body.setTranslation({ x: z.x, y: 0.1, z: z.z }, true)
  })
  await expect(page.getByRole('status').filter({ hasText: 'Projets' })).toBeVisible({ timeout: 5000 })
  await page.screenshot({ path: `${SHOTS}/05-prompt.png` })
  await page.keyboard.press('KeyE')
  const dialog = page.getByRole('dialog', { name: /projets/i })
  await expect(dialog).toBeVisible()
  await page.waitForTimeout(700)
  await page.screenshot({ path: `${SHOTS}/06-overlay-projets.png` })
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()

  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog', { name: /pause/i })).toBeVisible()
  await page.screenshot({ path: `${SHOTS}/07-pause.png` })
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog', { name: /pause/i })).toBeHidden()

  // Camera stays out of walls: back the player against the hobbies shop facade (x = 6) on the main street.
  await page.evaluate(() => {
    const g = (window as unknown as { __gatta: { playerState: { body: { setTranslation(v: object, w: boolean): void } }; orbit: { yaw: number; pitch: number; distance: number } } }).__gatta
    g.playerState.body.setTranslation({ x: 4.6, y: 0.3, z: -31.5 }, true)
    g.orbit.yaw = Math.PI / 2 // camera on the wall side (+x)
    g.orbit.pitch = 0.2
    g.orbit.distance = 8
  })
  await page.waitForTimeout(900)
  const camX = await page.evaluate(
    () => (window as unknown as { __gatta: { camera: { position: { x: number } } } }).__gatta.camera.position.x,
  )
  expect(camX).toBeLessThan(6) // the facade is at x = 6
  await page.screenshot({ path: `${SHOTS}/08-camera-wall.png` })

  const stats = await page.evaluate(() => {
    const r = (window as unknown as { __gatta: { renderer: { info: { render: { calls: number; triangles: number } } } } }).__gatta.renderer
    return { calls: r.info.render.calls, triangles: r.info.render.triangles }
  })
  console.log('render stats', JSON.stringify(stats))
  expect(errors).toEqual([])
})

test('recruiter mode never downloads the 3D chunk', async ({ page }) => {
  const errors = trackErrors(page)
  const scripts: string[] = []
  page.on('request', (r) => {
    if (r.resourceType() === 'script') scripts.push(r.url())
  })
  await page.goto('/?mode=recruteur')
  const nav = page.getByRole('navigation', { name: /sections/i })
  await expect(nav).toBeVisible()
  await nav.getByRole('button', { name: 'Projets' }).click()
  await expect(page.getByRole('heading', { name: 'RONFLEX' })).toBeVisible()
  await page.screenshot({ path: `${SHOTS}/09-recruiter.png` })
  expect(scripts.filter((u) => /\/(Game|vendor-(three|r3f|rapier))-/.test(u))).toEqual([])
  expect(errors).toEqual([])
})

test.describe('phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
  test('shows the 2D fallback', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('note')).toContainText(/version 3d/i)
    await expect(page.getByRole('navigation', { name: /sections/i })).toBeVisible()
    await page.screenshot({ path: `${SHOTS}/10-mobile.png` })
  })
})
