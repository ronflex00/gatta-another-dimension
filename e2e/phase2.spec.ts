import { expect, test, type Page } from '@playwright/test'
import { pinQuality } from './pinQuality'

pinQuality()

const SHOTS = 'docs/screenshots/phase-2'

type Gatta = {
  renderer: { info: { render: { calls: number } } }
  scene: { getObjectByName(n: string): { userData: Record<string, unknown> } | undefined }
  playerState: { grounded: boolean; speed: number; body: { setTranslation(v: object, w: boolean): void } }
  orbit: { yaw: number; pitch: number; distance: number }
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

const avatar = (page: Page) =>
  page.evaluate(() => {
    const g = (window as unknown as { __gatta: Gatta }).__gatta
    const gltf = g.scene.getObjectByName('GattaAvatar')
    return {
      gltf: !!gltf,
      procedural: !!g.scene.getObjectByName('ProceduralAvatar'),
      locomotion: (gltf?.userData.locomotion as string | undefined) ?? null,
    }
  })

const setCamera = (page: Page, yaw: number, pitch = 0.22, distance = 4.2) =>
  page.evaluate(([y, p, d]) => {
    const o = (window as unknown as { __gatta: Gatta }).__gatta.orbit
    o.yaw = y!; o.pitch = p!; o.distance = d!
  }, [yaw, pitch, distance])

test('GLB avatar replaces the placeholder and blends idle → walk → run', async ({ page }) => {
  const pageErrors: string[] = []
  page.on('pageerror', (e) => pageErrors.push(e.message))
  await enterWorld(page)
  await page.waitForFunction(() => {
    const g = (window as unknown as { __gatta: Gatta }).__gatta
    return g.scene.getObjectByName('GattaAvatar')?.userData.locomotion === 'Idle'
  }, null, { timeout: 30_000 })
  expect(await avatar(page)).toMatchObject({ gltf: true, procedural: false, locomotion: 'Idle' })

  // Idle from three angles (the camera yaw is the orbit around the player).
  for (const [name, yaw] of [['front', Math.PI], ['threequarter', Math.PI * 0.75], ['back', 0]] as const) {
    await setCamera(page, yaw)
    await page.waitForTimeout(500)
    await page.screenshot({ path: `${SHOTS}/ingame-idle-${name}.png` })
  }

  // Movement is camera-relative: the key picks which side of the avatar the camera sees.
  const views = [['side', ['KeyD']], ['front', ['KeyS']], ['threequarter', ['KeyW', 'KeyD']]] as const
  for (const [gait, keys] of [['walk', []], ['run', ['ShiftLeft']]] as const) {
    for (const [view, dirs] of views) {
      await setCamera(page, Math.PI, 0.2, 4.6)
      for (const k of [...keys, ...dirs]) await page.keyboard.down(k)
      // the gait follows the speed ramp: give slow software-GL frames time to reach it
      await expect.poll(async () => (await avatar(page)).locomotion, { timeout: 6000 }).toBe(gait === 'walk' ? 'Walk' : 'Run')
      await page.waitForTimeout(300)
      await page.screenshot({ path: `${SHOTS}/ingame-${gait}-${view}.png` })
      for (const k of [...keys, ...dirs]) await page.keyboard.up(k)
      await page.waitForTimeout(150)
    }
  }
  await page.waitForTimeout(1200)
  expect((await avatar(page)).locomotion).toBe('Idle')
  expect(pageErrors).toEqual([])
})

test('falls back to the previous avatar GLB when the new one cannot load', async ({ page }) => {
  const pageErrors: string[] = []
  page.on('pageerror', (e) => pageErrors.push(e.message))
  const loaded: string[] = []
  page.on('requestfinished', (r) => { if (r.url().includes('/models/gatta-avatar')) loaded.push(r.url()) })
  await page.route('**/models/gatta-avatar.glb', (r) => r.abort())
  await enterWorld(page)
  await page.waitForTimeout(1500)
  expect(await avatar(page)).toMatchObject({ gltf: true, procedural: false })
  expect(loaded.some((u) => u.endsWith('/models/gatta-avatar-legacy.glb'))).toBe(true)
  expect(pageErrors).toEqual([])
})

test('falls back to the placeholder avatar when no GLB can load', async ({ page }) => {
  const pageErrors: string[] = []
  page.on('pageerror', (e) => pageErrors.push(e.message))
  await page.route('**/models/gatta-avatar*.glb', (r) => r.abort())
  await enterWorld(page)
  await page.waitForTimeout(1500)
  expect(await avatar(page)).toMatchObject({ gltf: false, procedural: true })
  // still playable
  await page.keyboard.down('KeyW')
  await page.waitForTimeout(600)
  const speed = await page.evaluate(() => (window as unknown as { __gatta: Gatta }).__gatta.playerState.speed)
  await page.keyboard.up('KeyW')
  expect(speed).toBeGreaterThan(1)
  await page.screenshot({ path: `${SHOTS}/ingame-fallback.png` })
  expect(pageErrors).toEqual([])
})
