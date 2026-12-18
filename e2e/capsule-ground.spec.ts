import { expect, test, type Page } from '@playwright/test'
import { pinQuality } from './pinQuality'

pinQuality()

/**
 * The physics capsule stays on what it stands on: CONTROLLER_OFFSET (2 cm) over the road or the sidewalk,
 * within 2 mm, while it walks, runs, and after it stops. The avatar's rise then only makes up the visible
 * floor's thickness over the physical ground, far below its 8 cm ceiling.
 *
 * Main street (Rapier ground: road at 0, sidewalks at 0.12): the west sidewalk spans x −6…−3.5.
 */
const OFFSET = 0.02
const CURB = -3.5
const SIDEWALK_MID = -4.75
const Z = -40
const WEST = Math.PI / 2 // W walks toward −x
const EAST = -Math.PI / 2
const NORTH = 0

type Sample = { x: number; y: number; z: number; moving: boolean; rise: number; riseTarget: number }

const g = (page: Page) => page.evaluate(() => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const w = (window as any).__gatta
  const b = w.playerState.body.translation()
  return { x: b.x, z: b.z }
})

test('the capsule keeps its 2 cm gap within 2 mm on the road and a sidewalk, moving and stopped', async ({ page }) => {
  test.setTimeout(240_000)
  await page.goto('/?debug')
  await page.getByRole('button', { name: /explorer le quartier/i }).click()
  await page.waitForFunction(() => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const w = (window as any).__gatta
    return !!w && w.renderer.info.render.calls > 0 && w.playerState.grounded && w.scene.getObjectByName('GattaAvatar')?.userData.feet
  }, null, { timeout: 90_000 })
  await page.mouse.move(720, 450)
  // sample every rendered frame: the physics body (not the interpolated view) and the avatar's rise
  await page.evaluate(() => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const w = (window as any).__gatta
    const av = w.scene.getObjectByName('GattaAvatar')
    const samples: Sample[] = []
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    ;(window as any).__capsule = samples
    const tick = () => {
      const b = w.playerState.body.translation()
      const f = av.userData.feet
      samples.push({ x: b.x, y: b.y, z: b.z, moving: w.playerState.speed > 0.01, rise: f.rise, riseTarget: f.riseTarget })
      requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  })
  const yaw = (v: number) => page.evaluate((y) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    Object.assign((window as any).__gatta.orbit, { yaw: y })
  }, v)
  const settle = () => page.waitForFunction(() => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const w = (window as any).__gatta
    return w.playerState.speed < 0.01
  }, null, { timeout: 30_000 }).then(() => page.waitForTimeout(2000))
  const moveUntil = async (key: 'W', run: boolean, done: (p: { x: number; z: number }) => boolean) => {
    if (run) await page.keyboard.down('ShiftLeft')
    await page.keyboard.down(`Key${key}`)
    for (let i = 0; i < 300 && !done(await g(page)); i++) await page.waitForTimeout(20)
    await page.keyboard.up(`Key${key}`)
    if (run) await page.keyboard.up('ShiftLeft')
    await settle()
  }

  await page.evaluate(([x, z]) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    ;(window as any).__gatta.playerState.body.setTranslation({ x, y: 0.4, z }, true)
  }, [-0.5, Z])
  await page.waitForTimeout(2000)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await page.evaluate(() => { (window as any).__capsule.length = 0 })

  await yaw(WEST)
  await moveUntil('W', false, (p) => p.x < -2) // walk on the road, stop on it
  await moveUntil('W', false, (p) => p.x < SIDEWALK_MID) // up onto the sidewalk, stop on it
  await yaw(NORTH)
  await moveUntil('W', true, (p) => p.z < Z - 4) // run along it, stop
  await yaw(EAST)
  await moveUntil('W', true, (p) => p.x > 0) // run back down onto the road, stop

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const samples: Sample[] = await page.evaluate(() => (window as any).__capsule)
  const onSidewalk = (s: Sample) => s.x < CURB && s.x > -6
  const nearCurb = (s: Sample) => Math.abs(s.x - CURB) < 0.35
  const groups = {
    'road, moving': samples.filter((s) => s.moving && !onSidewalk(s) && !nearCurb(s)),
    'sidewalk, moving': samples.filter((s) => s.moving && onSidewalk(s) && !nearCurb(s)),
    'road, stopped': samples.filter((s) => !s.moving && !onSidewalk(s) && !nearCurb(s)),
    'sidewalk, stopped': samples.filter((s) => !s.moving && onSidewalk(s) && !nearCurb(s)),
  }
  const mm = (m: number) => `${(m * 1000).toFixed(2)} mm`
  const report: string[] = []
  for (const [where, list] of Object.entries(groups)) {
    const gaps = list.map((s) => s.y - (onSidewalk(s) ? 0.12 : 0) - OFFSET)
    const worst = Math.max(...gaps.map(Math.abs))
    report.push(`${where}: ${list.length} frames, gap error ${mm(Math.min(...gaps))}…${mm(Math.max(...gaps))}`)
    expect(list.length, `${where}: frames`).toBeGreaterThan(5)
    expect.soft(worst, `${where}: worst gap error ${mm(worst)}`).toBeLessThan(0.002)
  }
  const maxRise = Math.max(...samples.map((s) => s.rise))
  const maxTarget = Math.max(...samples.map((s) => s.riseTarget))
  report.push(`avatar rise: max ${mm(maxRise)}, max target ${mm(maxTarget)}`)
  test.info().annotations.push({ type: 'mesures', description: report.join(' | ') })
  console.log(report.join('\n'))
  // the asphalt is drawn 1 cm over the physical road, the sidewalk at its physical height
  expect.soft(maxTarget, `avatar rise target ${mm(maxTarget)}`).toBeLessThan(0.012)
})
