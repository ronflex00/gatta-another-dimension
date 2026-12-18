import { expect, test, type Page } from '@playwright/test'
import { pinQuality } from '../e2e/pinQuality'

pinQuality()

const SHOTS = 'docs/screenshots/phase-6/navigateurs'

type Gatta = { renderer: { info: { render: { calls: number } }; capabilities: { isWebGL2: boolean } }; playerState: { grounded: boolean; position: { x: number; z: number } } }
const gatta = (page: Page) => page.evaluate(() => {
  const g = (window as unknown as { __gatta?: Gatta }).__gatta
  return g ? { calls: g.renderer.info.render.calls, grounded: g.playerState.grounded, x: g.playerState.position.x, z: g.playerState.position.z, webgl2: g.renderer.capabilities.isWebGL2 } : null
})

function trackErrors(page: Page): string[] {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  return errors
}

test('3D: intro, real loading progress, world, walk, section, pause, no console error', async ({ page, browser }, info) => {
  const name = info.project.name
  console.log(name, browser.browserType().name(), browser.version())
  const errors = trackErrors(page)
  await page.goto('/?debug')
  await expect(page.getByRole('heading', { name: /gatta/i })).toBeVisible()
  await page.getByRole('button', { name: /explorer le quartier/i }).click()

  // the loading screen reports a value that only goes up, then gives way to the world
  const bar = page.getByRole('progressbar')
  await expect(bar).toBeVisible({ timeout: 20_000 })
  const seen: number[] = []
  while (await bar.isVisible()) {
    const v = await bar.getAttribute('aria-valuenow').catch(() => null)
    if (v !== null) seen.push(Number(v))
    await page.waitForTimeout(250)
  }
  expect(seen.length).toBeGreaterThan(1)
  expect(seen.every((v, i) => i === 0 || v >= seen[i - 1]!)).toBe(true)
  await expect.poll(async () => (await gatta(page))?.grounded, { timeout: 120_000 }).toBe(true)
  const start = (await gatta(page))!
  expect(start.webgl2).toBe(true)
  await page.waitForTimeout(800)
  await page.screenshot({ path: `${SHOTS}/${name}-monde.png` })

  await page.keyboard.down('KeyW')
  await page.waitForTimeout(1500)
  await page.keyboard.up('KeyW')
  const walked = (await gatta(page))!
  expect(walked.z).toBeLessThan(start.z - 1)

  await page.evaluate(() => {
    const g = (window as unknown as { __gatta: { playerState: { body: { setTranslation(v: object, w: boolean): void } }; zones: { id: string; x: number; z: number }[] } }).__gatta
    const z = g.zones.find((zone) => zone.id === 'projects')!
    g.playerState.body.setTranslation({ x: z.x, y: 0.1, z: z.z }, true)
  })
  await expect(page.getByRole('status').filter({ hasText: 'Projets' })).toBeVisible({ timeout: 10_000 })
  await page.keyboard.press('KeyE')
  const dialog = page.getByRole('dialog', { name: /projets/i })
  await expect(dialog).toBeVisible()
  await page.waitForTimeout(700)
  await page.screenshot({ path: `${SHOTS}/${name}-projets.png` })
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()

  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog', { name: /pause/i })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog', { name: /pause/i })).toBeHidden()
  expect(errors).toEqual([])
})

test('recruiter mode: sections, no 3D download, no console error', async ({ page }, info) => {
  const name = info.project.name
  const errors = trackErrors(page)
  const scripts: string[] = []
  page.on('request', (r) => { if (r.resourceType() === 'script') scripts.push(r.url()) })
  await page.goto('/?mode=recruteur')
  const nav = page.getByRole('navigation', { name: /sections/i })
  await expect(nav).toBeVisible()
  await nav.getByRole('button', { name: 'Projets' }).click()
  await expect(page.getByRole('heading', { name: 'RONFLEX' })).toBeVisible()
  await page.waitForTimeout(500)
  await page.screenshot({ path: `${SHOTS}/${name}-recruteur.png` })
  expect(scripts.filter((u) => /\/(Game|vendor-(three|r3f|rapier))-/.test(u))).toEqual([])
  expect(errors).toEqual([])
})
