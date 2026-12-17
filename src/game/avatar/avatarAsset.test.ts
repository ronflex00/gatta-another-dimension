// @vitest-environment node
/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { AnimationMixer, Mesh, Quaternion, SkinnedMesh, Vector3, type Object3D } from 'three'
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { beforeAll, describe, expect, it } from 'vitest'
import { AVATAR, GAIT } from './characterConfig'
import { LOCKS_FAR } from './avatarLod'
import { AVATAR_CLIPS, HAND_BONE, measureBallSocket } from './ballSocket'
import { measureSoleProbes } from './soleProbes'

/** Contract between the Blender generator and the runtime, checked on the shipped file. */
let gltf: GLTF
/** every bone's transform as loaded (the bind pose), before any test plays a clip */
const restPose = new Map<string, readonly [Vector3, Quaternion, Vector3]>()
// AVATAR_GLB=<path> checks a candidate build against the same contract before it is shipped
const file = process.env.AVATAR_GLB ?? resolve(process.cwd(), 'public', AVATAR.url.replace(/^\//, ''))

beforeAll(async () => {
  const buf = readFileSync(file)
  await MeshoptDecoder.ready
  gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
    .parseAsync(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '')
  gltf.scene.traverse((o) => { restPose.set(o.name, [o.position.clone(), o.quaternion.clone(), o.scale.clone()]) })
})

/**
 * The two points of each sneaker sole that carry the body, in the foot bone's space, from the bind
 * pose of the shipped sole mesh: the heel (rear end of the flat bottom: strike, foot flat) and the
 * front end of the flat bottom, where the rigid shoe pivots at push-off (its toe is sprung up).
 */
/** Runs `fn` with every node back in its transform as loaded (the bind pose), then restores the pose. */
function withRestPose<T>(fn: () => T): T {
  const saved: [Object3D, Vector3, Quaternion, Vector3][] = []
  gltf.scene.traverse((o) => {
    const r = restPose.get(o.name)
    if (!r) return
    saved.push([o, o.position.clone(), o.quaternion.clone(), o.scale.clone()])
    o.position.copy(r[0]); o.quaternion.copy(r[1]); o.scale.copy(r[2])
  })
  gltf.scene.updateMatrixWorld(true)
  try {
    return fn()
  } finally {
    for (const [o, p, q, sc] of saved) { o.position.copy(p); o.quaternion.copy(q); o.scale.copy(sc) }
    gltf.scene.updateMatrixWorld(true)
  }
}

/** Heel and push-off pivot of each sole in its foot bone's space (the runtime's own measure). */
const soleProbes = () => withRestPose(() => measureSoleProbes(gltf.scene)!)

/**
 * Plays an in-place gait loop for two cycles while the root moves forward (+Z) at `speed`, and
 * follows the two points of each sole that touch the ground (soleProbes). For each phase where such a
 * point is down (within 1 cm of the ground), it measures how far that point drifts on the ground in
 * world space. The ankle itself legitimately travels while the foot rolls from heel to toe, so it is
 * not the right probe.
 */
function measureSlip(state: 'Walk' | 'Run', speed: number) {
  const clip = gltf.animations.find((c) => c.name === AVATAR.clips[state])!
  const feet = ['Foot_L', 'Foot_R'].map((n) => gltf.scene.getObjectByName(n)!)
  const probes = soleProbes()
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
    let start: Vector3 | null = null
    let worst = 0
    for (const p of track) {
      if (p.y < 0.01) {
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

/**
 * Lowest point of each shoe sole, per sampled frame of a clip, from the skinned vertices themselves
 * (what the player sees touch the ground), in metres above the avatar's ground plane (y = 0).
 */
function soleHeights(clipName: string, n = 120) {
  // the build joins meshes by material: one sole mesh, its vertices split by side in the bind pose
  // (the avatar faces +Z, so its left foot is on +X)
  let sole: SkinnedMesh | undefined
  gltf.scene.traverse((o) => {
    if (o instanceof SkinnedMesh && !Array.isArray(o.material) && o.material.name === 'toon_shoe_sole') sole ??= o
  })
  const pos = sole!.geometry.getAttribute('position')
  const sides: number[][] = [[], []]
  for (let k = 0; k < pos.count; k++) sides[pos.getX(k) > 0 ? 0 : 1]!.push(k)
  const clip = gltf.animations.find((c) => c.name === clipName)!
  const mixer = new AnimationMixer(gltf.scene)
  mixer.clipAction(clip).play()
  const v = new Vector3()
  const out: [number, number][] = []
  for (let i = 0; i < n; i++) {
    mixer.setTime((clip.duration * i) / n)
    gltf.scene.updateMatrixWorld(true)
    sole!.skeleton.update()
    out.push(sides.map((ids) => {
      let low = Infinity
      for (const k of ids) low = Math.min(low, sole!.localToWorld(sole!.getVertexPosition(k, v)).y)
      return low
    }) as [number, number])
  }
  mixer.stopAllAction()
  mixer.uncacheRoot(gltf.scene)
  return out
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

  /**
   * Leg track over a clip, in the avatar's space (x = its left): the least sideways gap between the
   * ankle centres, the least distance of each ankle to the pelvis's mean line (negative = crossed it),
   * how far a knee falls inside its hip-ankle line (valgus), and the front-back gap of the ankles.
   */
  const legTrack = (clipName: string) => {
    const clip = gltf.animations.find((c) => c.name === clipName)!
    const mixer = new AnimationMixer(gltf.scene)
    mixer.clipAction(clip).play()
    const P = (n: string) => gltf.scene.getObjectByName(n)!.getWorldPosition(new Vector3())
    const n = 80
    const frames: Record<string, Vector3>[] = []
    for (let i = 0; i < n; i++) {
      mixer.setTime((clip.duration * i) / n)
      gltf.scene.updateMatrixWorld(true)
      frames.push(Object.fromEntries(['Hips', 'UpperLeg_L', 'UpperLeg_R', 'LowerLeg_L', 'LowerLeg_R', 'Foot_L', 'Foot_R'].map((b) => [b, P(b)])))
    }
    mixer.stopAllAction()
    mixer.uncacheRoot(gltf.scene)
    const centre = frames.reduce((s, f) => s + f.Hips!.x, 0) / n
    let gap = Infinity, toMidline = Infinity, kneeIn = -Infinity, stagger = 0
    for (const f of frames) {
      gap = Math.min(gap, f.Foot_L!.x - f.Foot_R!.x)
      stagger = Math.max(stagger, Math.abs(f.Foot_L!.z - f.Foot_R!.z))
      for (const [s, side] of [['L', 1], ['R', -1]] as const) {
        toMidline = Math.min(toMidline, (f[`Foot_${s}`]!.x - centre) * side)
        const hip = f[`UpperLeg_${s}`]!, knee = f[`LowerLeg_${s}`]!, ankle = f[`Foot_${s}`]!
        const axis = ankle.clone().sub(hip)
        const onLine = hip.clone().addScaledVector(axis, knee.clone().sub(hip).dot(axis) / axis.lengthSq())
        kneeIn = Math.max(kneeIn, (onLine.x - knee.x) * side)
      }
    }
    const hips = frames[0]!.UpperLeg_L!.x - frames[0]!.UpperLeg_R!.x
    return { gap, toMidline, kneeIn, stagger, hips }
  }

  it('walks and runs with the feet under the hips: no catwalk, no foot across the midline, knees over the feet', () => {
    for (const clip of ['Walk', 'Run']) {
      const t = legTrack(clip)
      expect(t.gap, `${clip} ankle gap`).toBeGreaterThanOrEqual(0.75 * t.hips)
      expect(t.toMidline, `${clip} ankle to the midline`).toBeGreaterThanOrEqual(0.06)
      expect(t.kneeIn, `${clip} knee inside the hip-ankle line`).toBeLessThanOrEqual(0.02)
    }
  })

  it('stands at idle with the feet about hip-width apart, side by side', () => {
    const t = legTrack('Idle')
    expect(t.gap).toBeGreaterThanOrEqual(0.9 * t.hips)
    expect(t.gap).toBeLessThanOrEqual(1.4 * t.hips)
    expect(t.stagger).toBeLessThanOrEqual(0.08)
    expect(t.kneeIn).toBeLessThanOrEqual(0.02)
    // basketball stance: athletic, wider than the hips but not a split
    const b = legTrack('BasketballIdle')
    expect(b.gap).toBeLessThanOrEqual(1.7 * b.hips)
  })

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

  it('finds the heel and the push-off pivot of each sneaker sole, on the floor, for the runtime foot lock', () => {
    withRestPose(() => {
      const probes = measureSoleProbes(gltf.scene)!
      expect(probes).toHaveLength(2)
      for (const [side, [heel, ball]] of (['Foot_L', 'Foot_R'] as const).map((n, i) => [n, probes[i]!] as const)) {
        const foot = gltf.scene.getObjectByName(side)!
        const ankle = foot.getWorldPosition(new Vector3())
        const h = foot.localToWorld(heel.clone()), b = foot.localToWorld(ball.clone())
        expect(Math.abs(h.y), `${side} heel on the floor`).toBeLessThan(0.004)
        expect(Math.abs(b.y), `${side} pivot on the floor`).toBeLessThan(0.004)
        expect(ankle.z - h.z, `${side} heel behind the ankle`).toBeGreaterThan(0.03)
        expect(b.z - ankle.z, `${side} pivot well ahead (front of the flat sole)`).toBeGreaterThan(0.15)
      }
    })
  })

  it('keeps the soles on the ground within 1 cm: never sunk into it, never hovering when standing', () => {
    // standing clips: the lower sole touches the ground on every frame
    for (const clip of ['Idle', 'BasketballIdle']) {
      for (const [l, r] of soleHeights(clip)) {
        expect(Math.min(l, r), `${clip} lower sole`).toBeGreaterThanOrEqual(-0.01)
        expect(Math.min(l, r), `${clip} lower sole`).toBeLessThanOrEqual(0.01)
      }
    }
    // gaits: never below the ground; each foot comes down to it once a cycle (a run has a flight phase)
    for (const clip of ['Walk', 'Run']) {
      const h = soleHeights(clip)
      expect(Math.min(...h.flat()), `${clip} sunk`).toBeGreaterThanOrEqual(-0.01)
      for (const side of [0, 1]) expect(Math.min(...h.map((f) => f[side]!)), `${clip} lands`).toBeLessThanOrEqual(0.01)
      if (clip === 'Walk') for (const [l, r] of h) expect(Math.min(l, r), 'Walk support').toBeLessThanOrEqual(0.01)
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
