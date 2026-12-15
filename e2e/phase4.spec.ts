import { expect, test, type Page } from '@playwright/test'
import { pinQuality } from './pinQuality'

pinQuality()

const SHOTS = 'docs/screenshots/phase-4'

type Obj = { name: string; type?: string; visible: boolean; isSkinnedMesh?: boolean; userData: Record<string, unknown> }
type Gatta = {
  renderer: { info: { render: { calls: number; triangles: number } } }
  scene: { getObjectByName(n: string): unknown; traverse(f: (o: Obj) => void): void }
  playerState: { grounded: boolean; position: { x: number; y: number; z: number }; body: { setTranslation(v: object, w: boolean): void } }
  orbit: { yaw: number; pitch: number; distance: number }
  zones: { id: string; key?: string; x: number; z: number }[]
}
const g = () => (window as unknown as { __gatta: Gatta }).__gatta

async function enterWorld(page: Page) {
  await page.goto('/?debug')
  await page.getByRole('button', { name: /explorer le quartier/i }).click()
  await page.waitForFunction(() => {
    const w = (window as unknown as { __gatta?: Gatta }).__gatta
    return !!w && w.renderer.info.render.calls > 0 && w.playerState.grounded
  }, null, { timeout: 45_000 })
}

test('phase 4: lit half-court, ball prompt, swaying net, no console error', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  await enterWorld(page)

  // the floodlights are real spot lights aimed at the court
  const spots = await page.evaluate(() => {
    const out: string[] = []
    ;(window as unknown as { __gatta: Gatta }).__gatta.scene.traverse((o) => { if (o.type === 'SpotLight') out.push(o.name) })
    return out
  })
  expect(spots).toHaveLength(4)

  // walk up to the ball: its E prompt shows
  const ball = await page.evaluate(() => (window as unknown as { __gatta: Gatta }).__gatta.zones.find((z) => z.id === 'ball')!)
  await page.evaluate(([x, z]) => (window as unknown as { __gatta: Gatta }).__gatta.playerState.body.setTranslation({ x, y: 0.3, z }, true), [ball.x, ball.z])
  await expect(page.getByRole('status').filter({ hasText: /ballon/i })).toBeVisible({ timeout: 5000 })
  await page.screenshot({ path: `${SHOTS}/e2e-ball-prompt.png` })

  // E starts the 5 SHOTS mini-game (Phase 5, covered by phase5.spec); Escape comes back
  await page.keyboard.press('KeyE')
  await expect(page.getByText(/échap pour quitter/i)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('status').filter({ hasText: /ballon/i })).toBeVisible({ timeout: 5000 })
  await expect(page.getByRole('dialog')).toHaveCount(0)

  // the net sways: two captures of the hoop, avatar hidden, differ there
  await page.evaluate(() => {
    const w = (window as unknown as { __gatta: Gatta }).__gatta
    w.playerState.body.setTranslation({ x: 0.4, y: 0.3, z: -76.6 }, true)
    Object.assign(w.orbit, { yaw: 0.2, pitch: -0.3, distance: 2.2 })
    w.scene.traverse((o) => { if (o.isSkinnedMesh || o.userData.avatarPart) o.visible = false })
  })
  await page.waitForTimeout(1500)
  const net = (await page.evaluate(() => {
    const n = (window as unknown as { __gatta: Gatta }).__gatta.scene.getObjectByName('court-net') as { visible: boolean } | undefined
    return !!n
  }))
  expect(net).toBe(true)
  // screen rectangle around the net (rim centre 3.05 m up, net 0.42 m deep), the mural wall behind is static
  const clip = await page.evaluate(() => {
    const w = (window as unknown as { __gatta: Gatta & { camera: { position: { constructor: new (x: number, y: number, z: number) => { project(c: unknown): { x: number; y: number } } } } } }).__gatta
    const V = w.camera.position.constructor
    const pts = [[-0.25, 3.06], [0.25, 3.06], [-0.25, 2.6], [0.25, 2.6]].map(([x, y]) => new V(x!, y!, -78.425).project(w.camera))
    const xs = pts.map((p) => (p.x + 1) / 2 * innerWidth)
    const ys = pts.map((p) => (1 - p.y) / 2 * innerHeight)
    return { x: Math.min(...xs) - 4, y: Math.min(...ys) - 4, width: Math.max(...xs) - Math.min(...xs) + 8, height: Math.max(...ys) - Math.min(...ys) + 8 }
  })
  expect(clip.width).toBeGreaterThan(20)
  const a = await page.screenshot({ clip })
  await page.waitForTimeout(700)
  const b = await page.screenshot({ clip })
  expect(Buffer.compare(a, b)).not.toBe(0)
  await page.screenshot({ path: `${SHOTS}/e2e-net.png` })

  const stats = await page.evaluate(() => (window as unknown as { __gatta: Gatta }).__gatta.renderer.info.render)
  console.log('court render stats', JSON.stringify({ calls: stats.calls, triangles: stats.triangles }))
  expect(stats.calls).toBeLessThan(150)
  expect(errors).toEqual([])
})
