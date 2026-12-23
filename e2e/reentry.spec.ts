import { expect, test, type Page } from '@playwright/test'
import { pinQuality } from './pinQuality'
import { soleGaps } from './soleGap'

pinQuality()

/**
 * Pause → Accueil → Explorer mounts the world again on the same loaded avatar. Its rig must be measured
 * from the rest pose, not from the pose the last frame left (mid-stride legs, swinging locks): after the
 * round trip the idle soles still stand on the floor and the locks hang as on the first visit.
 */
const enter = async (page: Page) => {
  await page.getByRole('button', { name: /explorer le quartier/i }).click()
  await page.waitForFunction(() => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const g = (window as any).__gatta
    return !!g && g.renderer.info.render.calls > 0 && g.playerState.grounded && g.scene.getObjectByName('GattaAvatar')?.userData.locomotion === 'Idle'
  }, null, { timeout: 90_000 })
}

/** Idle at the plaza, settled: lock tips relative to the head bone (cm), and the sole gaps. */
const measure = async (page: Page) => {
  await page.evaluate(() => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const g = (window as any).__gatta
    g.playerState.body.setTranslation({ x: 6, y: 0.6, z: 6 }, true)
  })
  await page.waitForTimeout(5000)
  const locks = await page.evaluate(() => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const g = (window as any).__gatta
    const avatar = g.scene.getObjectByName('GattaAvatar')
    avatar.updateWorldMatrix(true, true)
    const inv = avatar.matrixWorld.clone().invert()
    const V = g.camera.position.constructor
    const out: number[][] = []
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    avatar.traverse((o: any) => {
      if (!/^Lock\d+_\d+$/.test(o.name) || o.children.some((c: { name: string }) => /^Lock/.test(c.name))) return
      const p = new V().setFromMatrixPosition(o.matrixWorld).applyMatrix4(inv)
      out.push([p.x * 100, p.y * 100, p.z * 100])
    })
    return out
  })
  return { locks, gaps: await page.evaluate(soleGaps) }
}

test('after Pause → Accueil → Explorer, the soles stand on the floor and the locks hang as on the first visit', async ({ page }) => {
  test.setTimeout(300_000)
  await page.goto('/?debug')
  await enter(page)
  const first = await measure(page)

  // leave in mid-stride: legs and locks far from their rest pose
  await page.keyboard.down('KeyW')
  await page.keyboard.down('ShiftLeft')
  await page.waitForTimeout(1500)
  await page.keyboard.press('Escape')
  await page.keyboard.up('ShiftLeft')
  await page.keyboard.up('KeyW')
  await page.getByRole('dialog', { name: /pause/i }).getByRole('button', { name: /accueil/i }).click()
  await enter(page)
  const second = await measure(page)

  expect(second.locks.length).toBe(first.locks.length)
  const drift = Math.max(...first.locks.map((a, i) => Math.hypot(...a.map((v, k) => v - second.locks[i]![k]!))))
  console.log('lock tip drift (cm)', drift.toFixed(2), 'gaps', JSON.stringify(second.gaps))
  expect(drift).toBeLessThan(1.5)
  for (const [part, r] of Object.entries(second.gaps!)) {
    expect(r, part).not.toBeNull()
    expect(Math.abs(r!.gap), `${part}: ${(r!.gap * 100).toFixed(1)} cm`).toBeLessThan(0.01)
  }
})
