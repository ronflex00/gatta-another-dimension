import { expect, test } from '@playwright/test'
import { pinQuality } from './pinQuality'

pinQuality()

/**
 * Standing still is standing still: the player walks (or runs) somewhere, lets go of every key and touches
 * nothing for 20 s. The body must not creep, tremble or step on its own. Three places: the plaza paving,
 * the raised yellow emblem, the court.
 */
const PLACES = [
  { id: 'plaza', x: 6, z: 6, yaw: 0.9, run: false },
  { id: 'yellow emblem', x: 1.2, z: -0.6, yaw: 2.5, run: false },
  { id: 'court', x: 4, z: -70, yaw: -1.2, run: true },
]

test('20 s of idle without input: the root stays within 1 mm, the soles within 2 mm, no foot lets go', async ({ page }) => {
  test.setTimeout(300_000)
  await page.goto('/?debug')
  await page.getByRole('button', { name: /explorer le quartier/i }).click()
  await page.waitForFunction(() => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const g = (window as any).__gatta
    return !!g && g.renderer.info.render.calls > 0 && g.playerState.grounded && g.scene.getObjectByName('GattaAvatar')?.userData.feet
  }, null, { timeout: 90_000 })
  await page.mouse.move(720, 450)
  for (const p of PLACES) {
    await page.evaluate(([x, z, yaw]) => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const g = (window as any).__gatta
      g.playerState.body.setTranslation({ x, y: 0.4, z }, true)
      Object.assign(g.orbit, { yaw })
    }, [p.x, p.z, p.yaw])
    await page.waitForTimeout(2000)
    if (p.run) await page.keyboard.down('ShiftLeft')
    await page.keyboard.down('KeyW')
    await page.waitForTimeout(1200)
    await page.keyboard.up('KeyW')
    if (p.run) await page.keyboard.up('ShiftLeft')
    // the stop eases out and the feet finish their stopping steps (slow motion on the CPU renderer: wait for
    // both feet planted for a whole second rather than a fixed time)
    await page.evaluate(() => new Promise<void>((done) => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const g = (window as any).__gatta
      const av = g.scene.getObjectByName('GattaAvatar')
      let since = performance.now()
      const tick = () => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const planted = g.playerState.speed < 0.01 && av.userData.footLock?.every((f: any) => f?.locked && !f.step)
        if (!planted) since = performance.now()
        if (performance.now() - since > 1000) done()
        else requestAnimationFrame(tick)
      }
      requestAnimationFrame(tick)
    }))
    const r = await page.evaluate(async () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const g = (window as any).__gatta
      const av = g.scene.getObjectByName('GattaAvatar')
      const bones = [g.scene.getObjectByName('Foot_L'), g.scene.getObjectByName('Foot_R')]
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      let probes: number[][][] | null = null
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      av.traverse((o: any) => { probes ??= o.userData.soleProbes ?? null })
      const pr = probes!.map((ps, k) => ps.map((a) => bones[k].position.clone().fromArray(a)))
      const v = bones[0].position.clone()
      const first = { root: null as number[] | null, body: null as number[] | null }
      let rootDrift = 0, bodyDrift = 0, frames = 0
      const soleMin = [Infinity, Infinity], soleMax = [-Infinity, -Infinity]
      const lets = [0, 0], was = [true, true]
      const events: string[] = []
      let last = performance.now(), maxDt = 0
      await new Promise<void>((done) => {
        const t0 = performance.now()
        const tick = () => {
          const root = av.getWorldPosition(v).toArray()
          const b = g.playerState.body.translation()
          const body = [b.x, b.y, b.z]
          first.root ??= root
          first.body ??= body
          rootDrift = Math.max(rootDrift, Math.hypot(root[0] - first.root![0], root[1] - first.root![1], root[2] - first.root![2]))
          bodyDrift = Math.max(bodyDrift, Math.hypot(body[0] - first.body![0], body[1] - first.body![1], body[2] - first.body![2]))
          for (const k of [0, 1]) {
            const y = Math.min(...pr[k]!.map((q) => q.clone().applyMatrix4(bones[k].matrixWorld).y))
            soleMin[k] = Math.min(soleMin[k]!, y)
            soleMax[k] = Math.max(soleMax[k]!, y)
            const locked = !!av.userData.footLock?.[k]?.locked
            if (was[k] && !locked) {
              lets[k]!++
              const f = av.userData.footLock[k]
              events.push(`${'LR'[k]} lets go at ${((performance.now() - t0) / 1000).toFixed(2)} s, slip ${f.slip} m, step ${f.step}`)
            }
            was[k] = locked
          }
          frames++
          maxDt = Math.max(maxDt, performance.now() - last)
          last = performance.now()
          if (performance.now() - t0 < 20_000) requestAnimationFrame(tick)
          else done()
        }
        requestAnimationFrame(tick)
      })
      return { frames, maxDt, rootDrift, bodyDrift, sole: [soleMax[0]! - soleMin[0]!, soleMax[1]! - soleMin[1]!], lets, events }
    })
    const mm = (m: number) => `${(m * 1000).toFixed(2)} mm`
    expect(r.frames, `${p.id}: frames sampled`).toBeGreaterThan(20)
    expect.soft(r.bodyDrift, `${p.id}: physics body drift ${mm(r.bodyDrift)}`).toBeLessThan(0.001)
    expect.soft(r.rootDrift, `${p.id}: avatar root drift ${mm(r.rootDrift)}`).toBeLessThan(0.001)
    expect.soft(r.sole[0]!, `${p.id}: left sole height range ${mm(r.sole[0]!)}`).toBeLessThan(0.002)
    expect.soft(r.sole[1]!, `${p.id}: right sole height range ${mm(r.sole[1]!)}`).toBeLessThan(0.002)
    expect.soft(r.lets, `${p.id}: feet letting go (${r.frames} frames, longest ${r.maxDt.toFixed(0)} ms): ${r.events.join('; ')}`).toEqual([0, 0])
  }
})
