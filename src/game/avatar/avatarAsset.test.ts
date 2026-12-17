// @vitest-environment node
/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { AnimationMixer, Mesh, SkinnedMesh, Vector3, type Object3D } from 'three'
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { beforeAll, describe, expect, it } from 'vitest'
import { AVATAR, GAIT } from './characterConfig'
import { LOCKS_FAR } from './avatarLod'
import { AVATAR_CLIPS, HAND_BONE, measureBallSocket } from './ballSocket'

/** Contract between the Blender generator and the runtime, checked on the shipped file. */
let gltf: GLTF
// AVATAR_GLB=<path> checks a candidate build against the same contract before it is shipped
const file = process.env.AVATAR_GLB ?? resolve(process.cwd(), 'public', AVATAR.url.replace(/^\//, ''))

beforeAll(async () => {
  const buf = readFileSync(file)
  await MeshoptDecoder.ready
  gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
    .parseAsync(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '')
})

/**
 * Plays an in-place gait loop for two cycles while the root moves forward (+Z) at `speed`, and
 * follows the two points of each sole that touch the ground: the heel (strike, foot flat) and the
 * ball of the foot (push-off). For each phase where such a point is down (within 1 cm of its lowest
 * height), it measures how far that point drifts on the ground in world space. The ankle itself
 * legitimately travels while the foot rolls from heel to toe, so it is not the right probe.
 */
function measureSlip(state: 'Walk' | 'Run', speed: number) {
  const clip = gltf.animations.find((c) => c.name === AVATAR.clips[state])!
  const feet = ['Foot_L', 'Foot_R'].map((n) => gltf.scene.getObjectByName(n)!)
  // sole points in each foot bone's space, from the bind pose: heel 5 cm behind and 9 cm below the
  // ankle, ball of the foot 11 cm forward and 9 cm down (both on the sole)
  gltf.scene.updateMatrixWorld(true)
  const probes = feet.map((f) => {
    const ankle = f.getWorldPosition(new Vector3())
    return [ankle.clone().add(new Vector3(0, -0.092, -0.05)), ankle.clone().add(new Vector3(0, -0.088, 0.11))]
      .map((w) => f.worldToLocal(w))
  })
  const mixer = new AnimationMixer(gltf.scene)
  mixer.clipAction(clip).play()
  const n = 400
  const dt = (2 * clip.duration) / n
  const tracks: Vector3[][] = [[], [], [], []] // L heel, L ball, R heel, R ball
  mixer.update(0)
  for (let i = 0; i <= n; i++) {
    gltf.scene.updateMatrixWorld(true)
    feet.forEach((f, k) => probes[k]!.forEach((q, j) => {
      tracks[k * 2 + j]!.push(f.localToWorld(q.clone()).add(new Vector3(0, 0, speed * i * dt)))
    }))
    mixer.update(dt)
  }
  mixer.stopAllAction()
  mixer.uncacheRoot(gltf.scene)
  const slips: number[] = []
  for (const track of tracks) {
    const minY = Math.min(...track.map((p) => p.y))
    let start: Vector3 | null = null
    let worst = 0
    for (const p of track) {
      if (p.y < minY + 0.01) {
        start ??= p
        worst = Math.max(worst, Math.hypot(p.x - start.x, p.z - start.z))
      } else if (start) {
        slips.push(worst)
        start = null
        worst = 0
      }
    }
  }
  return { slips, contacts: slips.length }
}

const meshes = (root: Object3D) => {
  const out: Mesh[] = []
  root.traverse((o) => { if (o instanceof Mesh) out.push(o) })
  return out
}

describe('avatar GLB', () => {
  it('weighs at most 3 MB', () => {
    expect(readFileSync(file).byteLength).toBeLessThanOrEqual(3 * 1024 * 1024)
  })

  it('has the Idle, Walk and Run clips', () => {
    const names = gltf.animations.map((c) => c.name)
    for (const clip of Object.values(AVATAR.clips)) expect(names).toContain(clip)
  })

  it('is fully skinned, with eye bones for the blink', () => {
    const all = meshes(gltf.scene)
    expect(all.length).toBeGreaterThan(0)
    expect(all.every((m) => m instanceof SkinnedMesh)).toBe(true)
    for (const bone of AVATAR.eyeBones) expect(gltf.scene.getObjectByName(bone)).toBeTruthy()
  })

  it('stays within 30k triangles in the near view, locks within 9k', () => {
    let total = 0
    let locks = 0
    // only one of Locks / Locks_Far is drawn at a time: the near view leaves the far LOD out
    for (const m of meshes(gltf.scene).filter((m) => (m.material as { name: string }).name !== LOCKS_FAR)) {
      const g = m.geometry
      const tris = (g.index ? g.index.count : g.attributes.position!.count) / 3
      total += tris
      if ((m.material as { name: string }).name === AVATAR.lockMaterial) locks += tris
    }
    expect(total).toBeLessThanOrEqual(30000)
    expect(locks).toBeGreaterThan(0)
    expect(locks).toBeLessThanOrEqual(9000)
  })

  it('carries the glasses frame and both lens sets on their own primitives (switchable by material)', () => {
    const names = meshes(gltf.scene).map((m) => (m.material as { name: string }).name)
    for (const mat of ['toon_face_glasses', 'toon_face_glasses_gold', 'toon_face_lens_clear', 'toon_face_lens_sun', 'toon_face_lens_glint']) {
      expect(names.filter((n) => n === mat).length, mat).toBeGreaterThanOrEqual(1)
    }
  })

  it('carries the per-vertex lock attributes used by the sway shader', () => {
    const lock = meshes(gltf.scene).find((m) => (m.material as { name: string }).name === AVATAR.lockMaterial)!
    const t = lock.geometry.getAttribute('_lockt')
    expect(t).toBeTruthy()
    expect(lock.geometry.getAttribute('_lockphase')).toBeTruthy()
    let max = 0
    for (let i = 0; i < t.count; i++) max = Math.max(max, t.getX(i))
    expect(max).toBeCloseTo(1, 1)
  })

  it('stands on the ground and faces +Z, like the fallback avatar', () => {
    const toe = new Vector3()
    const heel = new Vector3()
    gltf.scene.updateMatrixWorld(true)
    gltf.scene.getObjectByName('Foot_L')!.getWorldPosition(heel)
    const foot = gltf.scene.getObjectByName('Foot_L')!
    foot.localToWorld(toe.set(0, 0.1, 0)) // bone axis points from ankle to toe
    expect(heel.y).toBeGreaterThan(0)
    expect(heel.y).toBeLessThan(0.15)
    expect(toe.z).toBeGreaterThan(heel.z)
  })

  /** Worst toe-out (degrees, outward positive) of the two feet over a clip, from the Foot bones' heading. */
  const toeOut = (clipName: string) => {
    const clip = gltf.animations.find((c) => c.name === clipName)!
    const mixer = new AnimationMixer(gltf.scene)
    mixer.clipAction(clip).play()
    let worst = -Infinity
    const n = 60
    for (let i = 0; i <= n; i++) {
      mixer.setTime((clip.duration * i) / n)
      gltf.scene.updateMatrixWorld(true)
      const hips = gltf.scene.getObjectByName('Hips')!
      const fwd = hips.localToWorld(new Vector3(0, 0, 1)).sub(hips.getWorldPosition(new Vector3()))
      const hipsYaw = Math.atan2(fwd.x, fwd.z)
      for (const [name, side] of [['Foot_L', 1], ['Foot_R', -1]] as const) {
        const foot = gltf.scene.getObjectByName(name)!
        const ankle = foot.getWorldPosition(new Vector3())
        const toe = foot.localToWorld(new Vector3(0, 0.1, 0)).sub(ankle)
        const yaw = Math.atan2(toe.x, toe.z) - hipsYaw
        worst = Math.max(worst, (yaw * side * 180) / Math.PI)
      }
    }
    mixer.stopAllAction()
    mixer.uncacheRoot(gltf.scene)
    return worst
  }

  it('keeps the feet nearly parallel (no duck feet) standing and walking', () => {
    expect(toeOut('Idle'), 'Idle').toBeLessThanOrEqual(10)
    expect(toeOut('BasketballIdle'), 'BasketballIdle').toBeLessThanOrEqual(12)
    expect(toeOut('Walk'), 'Walk').toBeLessThanOrEqual(12)
  })

  it('keeps each planted foot still on the ground when the root moves at the declared gait speed (zero slip)', () => {
    for (const state of ['Walk', 'Run'] as const) {
      const { slips, contacts } = measureSlip(state, GAIT[state].speed)
      expect(contacts, state).toBeGreaterThanOrEqual(2) // both feet land once per cycle
      // drift of a planted ankle over its whole contact phase, metres
      expect(Math.max(...slips), `${state} slips ${slips.map((v) => v.toFixed(3))}`).toBeLessThan(0.02)
    }
  })

  it('slides clearly if the gait speed were wrong (the slip measure is sensitive)', () => {
    const { slips } = measureSlip('Walk', GAIT.Walk.speed * 1.3)
    expect(Math.max(...slips)).toBeGreaterThan(0.04)
  })

  it('has the basketball clips with the durations of the exported timings', () => {
    for (const name of ['BasketballIdle', 'Dribble', 'AimShot', 'Shoot', 'Celebrate'] as const) {
      const clip = gltf.animations.find((c) => c.name === name)
      expect(clip, name).toBeTruthy()
      expect(clip!.duration).toBeCloseTo(AVATAR_CLIPS.clips[name].duration, 2)
    }
  })

  const ballAt = (clipName: string, time: number) => {
    const socket = measureBallSocket(gltf.scene, gltf.animations)
    const mixer = new AnimationMixer(gltf.scene)
    mixer.clipAction(gltf.animations.find((c) => c.name === clipName)!).play()
    mixer.update(time)
    gltf.scene.updateMatrixWorld(true)
    const p = gltf.scene.getObjectByName(HAND_BONE)!.localToWorld(socket.clone())
    const head = gltf.scene.getObjectByName('Head')!.getWorldPosition(new Vector3())
    mixer.stopAllAction()
    mixer.uncacheRoot(gltf.scene)
    return { p, head }
  }

  it('carries the ball in the right hand to the exported release point at the release time', () => {
    const { p } = ballAt('Shoot', AVATAR_CLIPS.shootRelease)
    expect(p.distanceTo(new Vector3().fromArray(AVATAR_CLIPS.releaseBall))).toBeLessThan(0.03)
    const top = ballAt('Dribble', 0).p
    expect(top.distanceTo(new Vector3().fromArray(AVATAR_CLIPS.dribble.ballAtTop))).toBeLessThan(0.03)
  })

  it('never pushes the held ball into the head while aiming and shooting', () => {
    for (const [clip, t] of [['AimShot', 0], ['AimShot', 0.6], ['Shoot', 0.1], ['Shoot', 0.2], ['Shoot', 0.3], ['Shoot', AVATAR_CLIPS.shootRelease]] as const) {
      const { p, head } = ballAt(clip, t)
      // head bone sits at the jaw; the skull is ~0.13 m around a point 0.1 m above it
      expect(p.distanceTo(head.add(new Vector3(0, 0.1, 0))), `${clip}@${t}`).toBeGreaterThan(0.12 + 0.13)
    }
  })

  it('ships a light far LOD of the locks on the same bones', () => {
    const tris = (m: Mesh) => (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position!.count) / 3
    const byMaterial = (name: string) => meshes(gltf.scene).find((m) => (m.material as { name: string }).name === name) as SkinnedMesh | undefined
    const near = byMaterial(AVATAR.lockMaterial)
    const far = byMaterial(LOCKS_FAR)
    expect(near && far).toBeTruthy()
    expect(tris(far!)).toBeLessThanOrEqual(tris(near!) / 2)
    const lockBones = (m: SkinnedMesh) => m.skeleton.bones.filter((b) => /^Lock\d+_\d$/.test(b.name)).length
    expect(lockBones(far!)).toBeGreaterThan(0)
    expect(lockBones(far!)).toBe(lockBones(near!))
  })

  it('hangs the locks on bone chains for the spring physics', () => {
    const chains = []
    for (let c = 0; gltf.scene.getObjectByName(`Lock${c}_1`); c++) chains.push(c)
    expect(chains.length).toBeGreaterThanOrEqual(10)
    for (const c of chains) {
      expect(gltf.scene.getObjectByName(`Lock${c}_1`)!.parent!.name).toBe('Head')
      expect(gltf.scene.getObjectByName(`Lock${c}_4`)).toBeTruthy()
    }
  })
})
