import { expect, test, type Page } from '@playwright/test'
import { sections } from '../src/data/portfolio'
import { pinQuality } from './pinQuality'

pinQuality()

const SHOTS = 'docs/screenshots/phase-3'

type Gatta = {
  renderer: { info: { render: { calls: number; triangles: number } } }
  scene: { getObjectByName(n: string): unknown }
  camera: { position: { x: number; y: number; z: number } }
  playerState: { grounded: boolean; position: { x: number; y: number; z: number }; body: { setTranslation(v: object, w: boolean): void } }
  orbit: { yaw: number; pitch: number; distance: number }
  zones: { id: string; x: number; z: number }[]
}

async function enterWorld(page: Page) {
  await page.goto('/?debug')
  await page.getByRole('button', { name: /explorer le quartier/i }).click()
  await page.waitForFunction(
    () => {
      const g = (window as unknown as { __gatta?: Gatta }).__gatta
      return !!g && g.renderer.info.render.calls > 0 && g.playerState.grounded
    },
    null,
    { timeout: 45_000 },
  )
}

const teleport = (page: Page, x: number, z: number) =>
  page.evaluate(([px, pz]) => {
    (window as unknown as { __gatta: Gatta }).__gatta.playerState.body.setTranslation({ x: px, y: 0.3, z: pz }, true)
  }, [x, z])

const position = (page: Page) => page.evaluate(() => {
  const p = (window as unknown as { __gatta: Gatta }).__gatta.playerState.position
  return { x: p.x, y: p.y, z: p.z }
})

test('phase 3: walk the district, every section prompt, pigeons, no console error', async ({ page }) => {
  test.setTimeout(150_000)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  await enterWorld(page)
  await page.screenshot({ path: `${SHOTS}/01-spawn.png` })

  // The district is built: buildings, props, life.
  const built = await page.evaluate(() => {
    const s = (window as unknown as { __gatta: Gatta }).__gatta.scene
    return ['City', 'Props', 'Life', 'life-pigeons', 'props-lamp-solid'].map((n) => !!s.getObjectByName(n))
  })
  expect(built).toEqual([true, true, true, true, true])

  // Walk (for real, keyboard only) from the spawn up the main street to the court lot.
  await page.evaluate(() => { (window as unknown as { __gatta: Gatta }).__gatta.orbit.yaw = 0 })
  await page.keyboard.down('KeyW')
  await page.keyboard.down('ShiftLeft')
  await page.waitForFunction(() => (window as unknown as { __gatta: Gatta }).__gatta.playerState.position.z < -64, null, { timeout: 40_000 })
  await page.keyboard.up('ShiftLeft')
  await page.keyboard.up('KeyW')
  const atCourt = await position(page)
  expect(Math.abs(atCourt.x)).toBeLessThan(3) // came through the opening, never deflected sideways
  await page.waitForTimeout(500)
  await page.screenshot({ path: `${SHOTS}/02-court-lot.png` })

  // Every section has its E prompt in front of its building (contact also has the poster's).
  const zones = await page.evaluate(() => (window as unknown as { __gatta: Gatta }).__gatta.zones)
  const sectionZones = zones.filter((z) => z.id !== 'ball') // the ball's prompt is covered by phase4.spec
  expect(new Set(sectionZones.map((z) => z.id)).size).toBe(sections.length)
  for (const z of sectionZones) {
    await teleport(page, z.x, z.z)
    const title = sections.find((s) => s.id === z.id)!.title
    await expect(page.getByRole('status').filter({ hasText: title }), z.id).toBeVisible({ timeout: 5000 })
  }
  await page.screenshot({ path: `${SHOTS}/03-last-prompt.png` })

  // Pigeons on the plaza take off when the player walks into the flock.
  await teleport(page, -10, 8)
  await page.waitForTimeout(800)
  const birdsY = () => page.evaluate(() => {
    const mesh = (window as unknown as { __gatta: Gatta }).__gatta.scene.getObjectByName('life-pigeons') as unknown as {
      count: number; instanceMatrix: { array: Float32Array }
    }
    const ys: number[] = []
    for (let i = 0; i < 6; i++) ys.push(mesh.instanceMatrix.array[i * 16 + 13]!)
    return ys
  })
  // the plaza flock (first 6 instances, FLOCK_HOMES[0]) is on the ground, pecking (the prompt tour
  // above may have scared it a moment ago: wait for it to land again)
  await expect.poll(async () => Math.max(...(await birdsY())), { timeout: 15_000 }).toBeLessThan(0.5)
  await teleport(page, -6, 6)
  await expect.poll(async () => (await birdsY()).filter((y) => y > 1).length, { timeout: 10_000 }).toBeGreaterThanOrEqual(5)
  await page.screenshot({ path: `${SHOTS}/04-pigeons.png` })

  const stats = await page.evaluate(() => (window as unknown as { __gatta: Gatta }).__gatta.renderer.info.render)
  console.log('render stats', JSON.stringify({ calls: stats.calls, triangles: stats.triangles }))
  expect(stats.calls).toBeLessThan(150)
  expect(errors).toEqual([])
})
