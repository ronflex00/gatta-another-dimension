import { expect, test } from '@playwright/test'
import { pinQuality } from './pinQuality'
import { soleGaps } from './soleGap'

pinQuality()

/**
 * The idle sneakers stand on the floor that is drawn, in the real scene: the plaza paving, the raised
 * yellow emblem (3.5 cm), a crosswalk stripe, a sidewalk, the court and its painted key. The physics floor
 * is lower than the drawn one in most of these places, so a test on a flat plane cannot see a sinking sole.
 */
const PLACES = [
  { id: 'plaza', x: 6, z: 6 },
  { id: 'yellow emblem', x: 0, z: -2 },
  { id: 'crosswalk', x: 0, z: -17.5 },
  { id: 'sidewalk', x: -4.6, z: -40 },
  { id: 'court', x: 4, z: -72 },
  { id: 'court paint', x: 0, z: -76 },
]

test('idle soles stand on the drawn floor within 1 cm, heel and front, in several places of the district', async ({ page }) => {
  test.setTimeout(240_000)
  await page.goto('/?debug')
  await page.getByRole('button', { name: /explorer le quartier/i }).click()
  await page.waitForFunction(() => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const g = (window as any).__gatta
    return !!g && g.renderer.info.render.calls > 0 && g.playerState.grounded && g.scene.getObjectByName('GattaAvatar')?.userData.locomotion === 'Idle'
  }, null, { timeout: 90_000 })
  for (const p of PLACES) {
    await page.evaluate(([x, z]) => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (window as any).__gatta.playerState.body.setTranslation({ x, y: 0.6, z }, true)
    }, [p.x, p.z])
    // land and settle (the e2e browser renders slowly on the CPU)
    await page.waitForTimeout(4000)
    const gaps = await page.evaluate(soleGaps)
    expect(gaps, p.id).not.toBeNull()
    for (const [part, r] of Object.entries(gaps!)) {
      expect(r, `${p.id} ${part}: no floor under the sole`).not.toBeNull()
      expect(Math.abs(r!.gap), `${p.id} ${part}: ${(r!.gap * 100).toFixed(1)} cm (floor at ${r!.floor.toFixed(3)})`).toBeLessThan(0.01)
    }
  }
})
