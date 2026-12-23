import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import {
  AnimationClip, AnimationMixer, Euler, LoopOnce, Mesh, Quaternion, SkinnedMesh, Vector3,
  type AnimationAction, type Group, type Object3D,
} from 'three'
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { avatarLink, type BasketClip } from '../minigame/runtime'
import { dampFactor } from '../player/movement'
import { playerState } from '../player/playerState'
import { eyeOpenness } from './blink'
import { LEAN, LOOK, leanTarget, lookAngles, pickLookTarget } from './bodyMotion'
import { firstLoadable } from './avatarSource'
import { settleAvatarBy, useLoading } from '../../store/useLoading'
import { WARM_LIMIT } from '../../lib/worldLoader'
import { AVATAR, GAIT, type Locomotion } from './characterConfig'
import { HAND_BONE, measureBallSocket } from './ballSocket'
import { applyGlasses } from './glasses'
import { LOCK_SWAY, createLockUniforms, patchLockSway, swayTarget } from './lockSway'
import { lodManaged, lodVisible, selectLod, type LodLevel } from './avatarLod'
import { createChain, resetChain, stepChain, type Chain, type Sphere } from './lockSpring'
import { createFootLock, stepOut, updateFootLock } from './footLock'
import { leanUndo, unleanFoot } from './leanFeet'
import { pelvisDrop, solveLeg } from './legIk'
import { measureSoleProbes } from './soleProbes'
import { startLocomotion } from './locoActions'
import { advancePhase, blendForSpeed, selectLocomotion, startPhase } from './locomotion'
import { FRAME_ORDER } from '../frameOrder'
import { OUTLINE_NAME, createOutlineMaterial, toonify } from './toonify'
import { createPoseGuard } from './poseGuard'
import { restorePose } from './restPose'

/** development, or `?debug` (Playwright on the production build): the feet pass publishes its state */
const DEBUG_POSE = import.meta.env.DEV || (typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('debug'))

let pending: Promise<GLTF> | null = null

/** Loads the avatar once (cached promise, shared by the preload and the player). */
export function loadAvatar(): Promise<GLTF> {
  if (!pending) {
    // the loading screen follows the bytes, and waits until the avatar loaded or fell back
    const report = (e: ProgressEvent) => useLoading.getState().report('avatar', e.loaded, e.lengthComputable ? e.total : 0)
    pending = firstLoadable(AVATAR.urls, (url) => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url, report))
    void settleAvatarBy(pending, WARM_LIMIT)
  }
  return pending
}

/** Starts the download early; failures are handled where the avatar is mounted. */
export const preloadAvatar = () => {
  loadAvatar().catch(() => {})
}

const BASKET: readonly BasketClip[] = ['BasketballIdle', 'Dribble', 'AimShot', 'Shoot', 'Celebrate']
const ONE_SHOT: readonly BasketClip[] = ['Shoot', 'Celebrate']
/** Cross-fade into each basketball clip (s): the shot starts at once, the rest blends. */
const BASKET_FADE: Record<BasketClip, number> = { BasketballIdle: 0.25, Dribble: 0.2, AimShot: 0.12, Shoot: 0.05, Celebrate: 0.15 }

/** Toon look, lock sway shader and mixer for the generated avatar (idempotent per loaded scene). */
function setupRig(scene: Object3D, animations: AnimationClip[]) {
  // the scene is shared across mounts: measure the rig from its rest pose, not from the last frame's
  restorePose(scene)
  toonify(scene)
  applyGlasses(scene, AVATAR.glasses)
  let uniforms = createLockUniforms()
  let bindScale = 1
  // Locks on bone chains get spring physics; an older GLB without them keeps the shader sway.
  const locks = lockRig(scene)
  scene.traverse((o) => {
    if (!(o instanceof Mesh)) return
    // Skinned parts move well beyond their bind-pose bounds while walking.
    o.frustumCulled = false
    if (locks || !(o instanceof SkinnedMesh) || Array.isArray(o.material) || o.material.name !== AVATAR.lockMaterial) return
    uniforms = patchLockSway(o.material, uniforms)
    const shell = o.children.find((c): c is Mesh => c instanceof Mesh && c.name === OUTLINE_NAME)
    if (shell && !Array.isArray(shell.material) && !shell.material.userData.lockSway) {
      const m = createOutlineMaterial(0.5)
      patchLockSway(m, uniforms)
      shell.material = m
    }
    // Quantized meshes carry a scale in their bind matrix: the shader offset lives in that space.
    bindScale = new Vector3().setFromMatrixScale(o.bindMatrix).x || 1
  })

  // meshes switched by the level of detail (the far one starts hidden)
  const lodMeshes: Mesh[] = []
  scene.traverse((o) => {
    if (o instanceof Mesh && o.name !== OUTLINE_NAME && !Array.isArray(o.material) && lodManaged(o.material.name)) lodMeshes.push(o)
  })
  const applyLod = (level: LodLevel) => {
    for (const m of lodMeshes) m.visible = lodVisible(Array.isArray(m.material) ? '' : m.material.name, level)
  }
  applyLod('near')

  const mixer = new AnimationMixer(scene)
  const action = (state: Locomotion): AnimationAction => {
    const clip = AnimationClip.findByName(animations, AVATAR.clips[state])
    if (!clip) throw new Error(`Avatar clip "${AVATAR.clips[state]}" missing`)
    return mixer.clipAction(clip)
  }
  const loco: Record<Locomotion, AnimationAction> = { Idle: action('Idle'), Walk: action('Walk'), Run: action('Run') }
  // Basketball clips (Phase 5): optional, so an older GLB still walks; the mini-game then falls back to timers.
  const basket: Partial<Record<BasketClip, AnimationAction>> = {}
  for (const name of BASKET) {
    const clip = AnimationClip.findByName(animations, name)
    if (!clip) continue
    const a = mixer.clipAction(clip)
    if (ONE_SHOT.includes(name)) {
      a.setLoop(LoopOnce, 1)
      a.clampWhenFinished = true
    }
    basket[name] = a
  }
  const legs = legRig(scene)
  const pelvis = scene.getObjectByName('Hips') ?? null
  let socket: Vector3 | null = null
  try {
    socket = basket.AimShot ? measureBallSocket(scene, animations) : null
  } catch {
    socket = null
  }
  const hand = scene.getObjectByName(HAND_BONE) ?? null
  const eyes = AVATAR.eyeBones.map((n) => scene.getObjectByName(n)).filter((b): b is Object3D => !!b)
  const neck = scene.getObjectByName('Neck') ?? null
  const head = scene.getObjectByName('Head') ?? null
  // every bone a procedural pass edits after the mixer (leg IK, pelvis drop, look-at)
  const edited = [...(legs ?? []).flatMap((l) => [l.hip, l.knee, l.foot]), pelvis, neck, head].filter((b): b is Object3D => !!b)
  const guard = createPoseGuard(edited)
  return { mixer, loco, basket, socket, hand, eyes, neck, head, uniforms, bindScale, legs, pelvis, locks, applyLod, guard }
}

/**
 * Collision spheres for the locks, in the avatar's rest space (floor origin, +Z forward), each riding a
 * bone: cranium, face, neck, upper back and shoulders.
 */
const LOCK_COLLIDERS: readonly { bone: string; c: readonly [number, number, number]; r: number }[] = [
  { bone: 'Head', c: [0, 1.648, -0.005], r: 0.112 },
  { bone: 'Head', c: [0, 1.585, 0.04], r: 0.09 },
  { bone: 'Neck', c: [0, 1.47, -0.005], r: 0.07 },
  { bone: 'Chest', c: [0, 1.29, -0.015], r: 0.16 },
  { bone: 'Shoulder_L', c: [0.17, 1.4, 0], r: 0.08 },
  { bone: 'Shoulder_R', c: [-0.17, 1.4, 0], r: 0.08 },
]

interface LockChainRig {
  bones: Object3D[]
  restQ: Quaternion[]
  /** Joint rest positions in the head's space (root, two middle joints, tip). */
  restLocal: Vector3[]
  /** Collider radius for this chain: shrunk where the rest shape already sits closer. */
  radii: number[]
  chain: Chain
  rest: Vector3[]
}

/** Lock bone chains Lock{c}_1..4 under the head, measured in the rest pose of the loaded scene. */
function lockRig(scene: Object3D) {
  const head = scene.getObjectByName('Head')
  if (!head || !scene.getObjectByName('Lock0_1')) return null
  scene.updateMatrixWorld(true)
  const origin = scene.getWorldPosition(new Vector3())
  const colliders = LOCK_COLLIDERS.flatMap(({ bone, c, r }) => {
    const b = scene.getObjectByName(bone)
    if (!b) return []
    const world = new Vector3(...c).add(origin)
    return [{ bone: b, local: b.worldToLocal(world.clone()), world, r }]
  })
  const chains: LockChainRig[] = []
  for (let c = 0; scene.getObjectByName(`Lock${c}_1`); c++) {
    const bones = [1, 2, 3, 4].map((k) => scene.getObjectByName(`Lock${c}_${k}`)).filter((b): b is Object3D => !!b)
    if (bones.length !== 4) continue
    const world = bones.map((b) => b.getWorldPosition(new Vector3()))
    const radii = colliders.map(({ world: cw, r }) =>
      Math.min(r, ...world.slice(1).map((p) => p.distanceTo(cw) - 0.004)))
    chains.push({
      bones, restQ: bones.map((b) => b.quaternion.clone()),
      restLocal: world.map((p) => head.worldToLocal(p.clone())),
      radii, chain: createChain(world), rest: world.map((p) => p.clone()),
    })
  }
  const headQ = head.getWorldQuaternion(new Quaternion())
  const upLocal = new Vector3(0, 1, 0).applyQuaternion(headQ.invert())
  return { head, colliders, chains, upLocal, spheres: colliders.map(() => ({ c: new Vector3(), r: 0 }) as Sphere) }
}

const lockUp = new Vector3()
const lockCur = new Vector3()
const lockDir = new Vector3()
const lockDelta = new Quaternion()
const lockParentQ = new Quaternion()
const lockScale = new Vector3()

/** Steps every lock chain and turns its bones toward the simulated joints. */
function updateLocks(rig: NonNullable<ReturnType<typeof lockRig>>, avatar: Object3D, dt: number) {
  const scale = avatar.getWorldScale(lockScale).x
  rig.head.getWorldQuaternion(lockParentQ)
  lockUp.copy(rig.upLocal).applyQuaternion(lockParentQ)
  rig.colliders.forEach((col, i) => rig.spheres[i]!.c.copy(col.local).applyMatrix4(col.bone.matrixWorld))
  for (const lk of rig.chains) {
    lk.restLocal.forEach((p, i) => lk.rest[i]!.copy(p).applyMatrix4(rig.head.matrixWorld))
    lk.radii.forEach((r, i) => (rig.spheres[i]!.r = r * scale))
    stepChain(lk.chain, lk.rest, lockUp, rig.spheres, dt)
    for (let k = 0; k < 3; k++) {
      const bone = lk.bones[k]!
      bone.quaternion.copy(lk.restQ[k]!)
      bone.updateWorldMatrix(false, false)
      // where the next joint is now, and where the simulation wants it
      lockCur.copy(lk.bones[k + 1]!.position).applyMatrix4(bone.matrixWorld)
      lockDir.setFromMatrixPosition(bone.matrixWorld)
      lockCur.sub(lockDir)
      lockDir.subVectors(lk.chain.pos[k + 1]!, lockDir)
      if (lockCur.lengthSq() < 1e-12 || lockDir.lengthSq() < 1e-12) continue
      lockDelta.setFromUnitVectors(lockCur.normalize(), lockDir.normalize())
      bone.parent!.getWorldQuaternion(lockParentQ)
      // world delta -> the bone's local frame: q_local' = P^-1 · D · P · q_local
      bone.quaternion.premultiply(lockParentQ.clone().invert().multiply(lockDelta).multiply(lockParentQ))
      bone.updateWorldMatrix(false, false)
    }
  }
}

/** Sole probes of the older avatar (heel, ball of the foot), from its ankle in the bind pose (m). */
const SOLE = [[0, -0.092, -0.05], [0, -0.088, 0.11]] as const

function legRig(scene: Object3D) {
  let skinned: SkinnedMesh | null = null
  scene.traverse((o) => {
    if (!skinned && o instanceof SkinnedMesh && o.skeleton.bones.some((b) => b.name === 'Foot_L')) skinned = o
  })
  const mesh = skinned as SkinnedMesh | null
  if (!mesh) return null
  // measured in the rest pose of the freshly loaded scene (before any clip), in the avatar's own
  // space: origin on the floor, +Z forward
  scene.updateMatrixWorld(true)
  const origin = scene.getWorldPosition(new Vector3())
  // the sneakers' real heel and push-off pivot when the GLB has a separate sole, fixed probes otherwise
  const measured = measureSoleProbes(scene)
  const legs = (['L', 'R'] as const).map((side, i) => {
    const hip = scene.getObjectByName(`UpperLeg_${side}`)
    const knee = scene.getObjectByName(`LowerLeg_${side}`)
    const foot = scene.getObjectByName(`Foot_${side}`)
    if (!hip || !knee || !foot) return null
    const ankle = foot.getWorldPosition(new Vector3())
    const probes = measured?.[i] ?? SOLE.map(([x, y, z]) => foot.worldToLocal(ankle.clone().add(new Vector3(x, y, z))))
    // the higher of heel and ball in the bind pose: a sole at this height stands on the floor
    const restSole = Math.max(...probes.map((q) => foot.localToWorld(q.clone()).y)) - origin.y
    const len = hip.getWorldPosition(new Vector3()).distanceTo(knee.getWorldPosition(new Vector3())) + knee.getWorldPosition(new Vector3()).distanceTo(ankle)
    return { hip, knee, foot, probes, restSole, len, lock: createFootLock() }
  })
  if (!legs[0] || !legs[1]) return null
  // for the measuring tools (tools/record-avatar-motion.mjs): the probes the foot lock holds
  scene.userData.soleProbes = legs.map((l) => l!.probes.map((q) => q.toArray()))
  return [legs[0], legs[1]] as const
}

const worldQ = new Quaternion()
const localVel = new Vector3()
const tmpV = new Vector3()
const tmpQ = new Quaternion()
const avatarQ = new Quaternion()
const parentQ = new Quaternion()
const addQ = new Quaternion()
const euler = new Euler(0, 0, 0, 'YXZ')
const fwd = new Vector3()
const rootPos = new Vector3()
const ankleW = new Vector3()
const heelW = new Vector3()
const ballW = new Vector3()
const targetsW = [new Vector3(), new Vector3()] as const
const hipsW = [new Vector3(), new Vector3()] as const
const parentLeanQ = new Quaternion()
const leanQ = new Quaternion()
const undoQ = new Quaternion()
const UP = new Vector3(0, 1, 0)
const footWQ = new Quaternion()
const turnQ = new Quaternion()
/** a held foot whose leg would need the hips this much lower (m) steps out instead */
const STEP_OUT_DROP = 0.04
/** the body follows the visible floor at this rate (1/s), at most this high over the physics floor (m) */
const RISE_RATE = 20
const RISE_MAX = 0.08
const floors = [0, 0]

/** Rotates `bone` by `q` expressed in the avatar's space (A = avatar world rotation). */
function rotateInAvatarSpace(bone: Object3D, q: Quaternion, avatar: Quaternion) {
  bone.parent!.getWorldQuaternion(parentQ)
  tmpQ.copy(avatar).multiply(q).multiply(avatarQ.copy(avatar).invert()) // world-space rotation
  bone.quaternion.premultiply(parentQ.clone().invert().multiply(tmpQ).multiply(parentQ))
  bone.updateWorldMatrix(false, true)
}

export function GltfAvatar({ gltf }: { gltf: GLTF }) {
  const rig = useMemo(() => setupRig(gltf.scene, gltf.animations), [gltf])
  const root = useRef<Group>(null)
  const lag = useRef({ x: 0, z: 0 })
  const st = useRef({
    phase: 0, wasIdle: true, dominant: 'Idle' as Locomotion,
    basketW: 0, basketClip: null as BasketClip | null, basketSerial: -1,
    idleTime: 0, prevSpeed: 0, prevYaw: null as number | null, accF: 0, yawRate: 0,
    pitch: 0, roll: 0, lookYaw: 0, lookPitch: 0,
    hasRoot: false, rootX: 0, rootZ: 0, lod: 'near' as LodLevel, drop: 0,
    /** the body raised onto the visible floor (m), and the floor under the lower foot last frame */
    rise: 0, riseTarget: 0,
    /** floor under each planted foot, read once where it is held (x, z of its anchor): not re-read while it stays */
    floorAt: [null, null] as ({ x: number; z: number; probe: number; floor: number } | null)[],
  })

  useEffect(() => {
    const s = st.current
    s.phase = 0
    s.wasIdle = true
    s.basketW = 0
    s.basketClip = null
    startLocomotion(rig.loco)
    s.hasRoot = false
    s.rise = s.riseTarget = 0
    s.floorAt = [null, null]
    for (const leg of rig.legs ?? []) Object.assign(leg.lock, createFootLock())
    for (const lk of rig.locks?.chains ?? []) resetChain(lk.chain, lk.rest)
    if (root.current) root.current.userData.locomotion = 'Idle'
    avatarLink.hand = rig.hand
    avatarLink.socket = rig.socket
    return () => {
      rig.mixer.stopAllAction()
      if (avatarLink.hand === rig.hand) {
        avatarLink.hand = null
        avatarLink.socket = null
      }
    }
  }, [rig, gltf])

  useFrame(({ clock, camera }, rawDt) => {
    const dt = Math.min(rawDt, 0.1)
    const { loco, basket, mixer, eyes, uniforms, bindScale } = rig
    const s = st.current
    const g = root.current
    const speed = playerState.speed

    // ---- basketball layer: requested clip fades in over the locomotion, and back out
    const want = avatarLink.clip
    const wanted = want ? basket[want] : undefined
    if (want && wanted && (s.basketClip !== want || s.basketSerial !== avatarLink.clipSerial)) {
      const prev = s.basketClip ? basket[s.basketClip] : undefined
      wanted.reset().play()
      if (prev && prev !== wanted && s.basketW > 0) prev.crossFadeTo(wanted, BASKET_FADE[want], false)
      s.basketClip = want
      s.basketSerial = avatarLink.clipSerial
    }
    if (want && !wanted) avatarLink.clipTime = -1 // this rig cannot play it: the mini-game uses its timers
    const fade = wanted ? BASKET_FADE[want!] : AVATAR.crossFade
    const bTarget = wanted ? 1 : 0
    s.basketW += Math.sign(bTarget - s.basketW) * Math.min(Math.abs(bTarget - s.basketW), dt / Math.max(fade, 1e-3))
    if (!wanted && s.basketW <= 0 && s.basketClip) {
      for (const a of Object.values(basket)) a?.stop()
      s.basketClip = null
    }
    for (const a of Object.values(basket)) if (a) a.weight = s.basketW

    // ---- locomotion blend tree (one phase for walk and run, rate matched to the ground speed)
    const b = blendForSpeed(speed)
    if (s.wasIdle && b.idle < 0.999) s.phase = startPhase(s.phase) // first step from the passing pose
    s.wasIdle = b.idle >= 0.999
    s.phase = advancePhase(s.phase, b, dt)
    loco.Walk.time = s.phase * GAIT.Walk.duration
    loco.Run.time = s.phase * GAIT.Run.duration
    const lw = 1 - s.basketW
    loco.Idle.weight = b.idle * lw
    loco.Walk.weight = b.walk * lw
    loco.Run.weight = b.run * lw
    rig.guard.restore() // the mixer skips bones whose animated value is held: drop last frame's IK first
    mixer.update(dt)
    rig.guard.capture()
    if (want && wanted) avatarLink.clipTime = wanted.time

    s.dominant = selectLocomotion(speed, s.dominant)
    if (g) g.userData.locomotion = s.basketW > 0.5 && s.basketClip ? s.basketClip : s.dominant

    // Blink after the mixer, which rewrites every bone's scale from the clips.
    const open = eyeOpenness(clock.elapsedTime)
    for (const eye of eyes) eye.scale.y = open

    if (!g) return
    g.getWorldPosition(rootPos)
    const lod = selectLod(camera.position.distanceTo(rootPos), s.lod)
    if (lod !== s.lod) rig.applyLod((s.lod = lod))
    const free = 1 - s.basketW // procedural layers give way to the authored basketball clips

    // ---- whole-body lean: forward when accelerating, into the turn when cornering
    g.parent?.getWorldQuaternion(worldQ)
    fwd.set(0, 0, 1).applyQuaternion(worldQ)
    const yaw = Math.atan2(fwd.x, fwd.z)
    if (s.prevYaw !== null && dt > 0) {
      let dy = yaw - s.prevYaw
      if (dy > Math.PI) dy -= Math.PI * 2
      if (dy < -Math.PI) dy += Math.PI * 2
      s.yawRate += (dy / dt - s.yawRate) * dampFactor(10, dt)
      s.accF += ((speed - s.prevSpeed) / dt - s.accF) * dampFactor(10, dt)
    }
    s.prevYaw = yaw
    s.prevSpeed = speed
    const lean = leanTarget(s.accF, speed * s.yawRate, speed)
    const kLean = dampFactor(LEAN.rate, dt)
    s.pitch += (lean.pitch * free - s.pitch) * kLean
    s.roll += (lean.roll * free - s.roll) * kLean
    g.rotation.set(s.pitch, 0, s.roll)

    // ---- head look-at: ahead while moving, a nearby point of interest, the camera after a while idle
    s.idleTime = speed < 0.1 ? s.idleTime + dt : 0
    g.updateWorldMatrix(true, true)
    const toLocal = (x: number, y: number, z: number) => {
      tmpV.set(x, y, z)
      g.worldToLocal(tmpV)
      return { x: tmpV.x, y: tmpV.y, z: tmpV.z }
    }
    const p = playerState.position
    const vel = playerState.velocity
    const vlen = Math.hypot(vel.x, vel.z) || 1
    const target = pickLookTarget({
      moving: speed > 0.5,
      idleTime: s.idleTime,
      poi: playerState.poi ? toLocal(playerState.poi.x, playerState.poi.y, playerState.poi.z) : null,
      camera: toLocal(camera.position.x, camera.position.y, camera.position.z),
      ahead: toLocal(p.x + (vel.x / vlen) * 4, p.y + 1.6, p.z + (vel.z / vlen) * 4),
    })
    const look = target ? lookAngles(target) : { yaw: 0, pitch: 0, weight: 0 }
    const kLook = dampFactor(LOOK.rate, dt)
    s.lookYaw += (look.yaw * look.weight * free - s.lookYaw) * kLook
    s.lookPitch += (look.pitch * look.weight * free - s.lookPitch) * kLook
    if (rig.neck && rig.head && (Math.abs(s.lookYaw) > 1e-4 || Math.abs(s.lookPitch) > 1e-4)) {
      g.getWorldQuaternion(avatarQ)
      const A = avatarQ.clone()
      for (const [bone, share] of [[rig.neck, LOOK.neckShare], [rig.head, 1 - LOOK.neckShare]] as const) {
        addQ.setFromEuler(euler.set(-s.lookPitch * share, s.lookYaw * share, 0))
        rotateInAvatarSpace(bone, addQ, A)
      }
    }

    // ---- feet: a planted foot stays where it landed (leg IK), and settles with a small step when idle
    if (rig.legs) {
      g.getWorldPosition(rootPos)
      const teleported = s.hasRoot && Math.hypot(rootPos.x - s.rootX, rootPos.z - s.rootZ) > 0.6
      // the body stands on the visible floor under its lower foot, not on the physics floor below it
      s.rise = teleported ? s.riseTarget : s.rise + (s.riseTarget - s.rise) * dampFactor(RISE_RATE, dt)
      g.position.y = s.rise
      g.updateWorldMatrix(false, true)
      g.getWorldPosition(rootPos)
      const physicsY = rootPos.y - s.rise
      s.hasRoot = true
      s.rootX = rootPos.x
      s.rootZ = rootPos.z
      const [l, r] = rig.legs
      // the body leans (above) about the root; the feet do not: each foot is turned back to its unleaned
      // pose and the leg IK joins it to the leaning hips, so a rigid sneaker never digs into the ground
      const leaning = Math.abs(s.pitch) + Math.abs(s.roll) > 1e-3
      if (leaning) {
        const parent = g.parent ? g.parent.getWorldQuaternion(parentLeanQ) : parentLeanQ.identity()
        leanUndo(parent, leanQ.setFromEuler(g.rotation), undoQ)
      }
      const pass = ([[l, r], [r, l]] as const).map(([leg, other], k) => {
        if (leaning) unleanFoot(leg.foot, rootPos, undoQ, ankleW)
        else leg.foot.getWorldPosition(ankleW)
        heelW.copy(leg.probes[0]!).applyMatrix4(leg.foot.matrixWorld)
        ballW.copy(leg.probes[1]!).applyMatrix4(leg.foot.matrixWorld)
        if (leaning) {
          // the foot is turned back but still sits where the lean put it: its sole points belong at the
          // unleaned ankle
          leg.foot.getWorldPosition(tmpV).sub(ankleW).negate()
          heelW.add(tmpV)
          ballW.add(tmpV)
        }
        leg.foot.getWorldQuaternion(footWQ)
        const toe = tmpV.set(0, 1, 0).applyQuaternion(footWQ) // the foot bone runs from the ankle to the toes
        // this foot's floor: the higher of what is drawn under its heel and its push-off pivot. A planted
        // foot reads it where it is held (not where the animation sways it), once: the floor under a held
        // sole does not change until it lets go
        const held = leg.lock.locked && !teleported ? leg.lock : null
        const cached = s.floorAt[k]
        if (held && cached && cached.x === held.anchor.x && cached.z === held.anchor.z && cached.probe === held.probe) {
          floors[k] = cached.floor
        } else {
          const at = held?.drawn ?? [heelW, ballW]
          floors[k] = Math.max(playerState.surfaceAt(at[0].x, at[0].z), playerState.surfaceAt(at[1].x, at[1].z))
          s.floorAt[k] = held ? { x: held.anchor.x, z: held.anchor.z, probe: held.probe, floor: floors[k]! } : null
        }
        const floorK = Math.max(rootPos.y, floors[k]!)
        const t = updateFootLock(leg.lock, {
          ankle: ankleW, heel: heelW, ball: ballW, ground: floorK + leg.restSole, bodySpeed: speed,
          otherStepping: other.lock.stepping, teleported, dt, yaw: Math.atan2(toe.x, toe.z),
        })
        if (Math.abs(t.turn) > 1e-5) {
          // a planted foot keeps its heading while the body turns over it (the target already pivots)
          footWQ.premultiply(turnQ.setFromAxisAngle(UP, t.turn))
          leg.foot.parent!.getWorldQuaternion(parentLeanQ)
          leg.foot.quaternion.copy(parentLeanQ.invert().multiply(footWQ))
          leg.foot.updateWorldMatrix(false, true)
        }
        if (DEBUG_POSE) {
          // read by tools/record-avatar-motion.mjs, tools/record-idle.mjs and e2e/idle-still.spec.ts
          const dbg = (g.userData.footLock ??= [null, null]) as unknown[]
          dbg[k] = { locked: leg.lock.locked, w: +t.weight.toFixed(3), step: leg.lock.stepping, probe: leg.lock.probe,
            slip: +Math.hypot(leg.lock.slip.x, leg.lock.slip.z).toFixed(3), animY: +(Math.min(heelW.y, ballW.y) - rootPos.y).toFixed(3), lean: leaning, drop: +s.drop.toFixed(3) }
        }
        return { leg, target: targetsW[k]!.set(t.x, t.y, t.z), active: leaning || t.weight > 1e-3 || t.floor > 1e-4 || Math.abs(t.turn) > 1e-5 }
      })
      // next frame's rise: the visible floor under the lower foot over the physics floor (0 off the drawn
      // ground; capped: only paint and paving, a step has its own collider)
      const under = Math.min(floors[0]!, floors[1]!)
      s.riseTarget = Math.min(RISE_MAX, Math.max(0, under - physicsY))
      // a held foot far behind a body that leans and moves on: the hips come down a little rather than
      // the leg overstretching (it would leave the foot short of its target, dragged on the ground);
      // a foot that would need more than STEP_OUT_DROP (a sharp turn away from it) takes a step instead
      const reach = pass.map((p, k) => [p.leg.hip.getWorldPosition(hipsW[k]!), p.target] as const)
      pass.forEach((p, k) => { if (pelvisDrop([reach[k]!], l.len, UP) > STEP_OUT_DROP) stepOut(p.leg.lock) })
      const need = pelvisDrop(reach, l.len, UP)
      s.drop += (need - s.drop) * dampFactor(need > s.drop ? 30 : 6, dt)
      if (rig.pelvis && s.drop > 1e-4) {
        rig.pelvis.getWorldPosition(tmpV).y -= s.drop
        rig.pelvis.position.copy(rig.pelvis.parent!.worldToLocal(tmpV))
        rig.pelvis.updateWorldMatrix(false, true)
      }
      for (const p of pass) if (p.active || s.drop > 1e-4) solveLeg(p.leg.hip, p.leg.knee, p.leg.foot, p.target)
      if (DEBUG_POSE) {
        // read by tools/record-idle.mjs
        g.userData.feet = { rise: s.rise, riseTarget: s.riseTarget, floors: [floors[0], floors[1]], physicsY, drop: s.drop,
          speed, idleW: loco.Idle.weight, walkW: loco.Walk.weight, runW: loco.Run.weight,
          targets: pass.map((p) => p.target.toArray()) }
      }
    }

    // ---- locks: spring chains on bones (after the head's final pose)
    if (rig.locks) {
      updateLocks(rig.locks, g, dt)
      return
    }
    // Older GLB: lock sway in the shader, tips trail the motion in avatar space.
    g.getWorldQuaternion(worldQ).invert()
    localVel.set(playerState.velocity.x, 0, playerState.velocity.z).applyQuaternion(worldQ)
    const sway = swayTarget({ x: localVel.x, z: localVel.z })
    const k = dampFactor(LOCK_SWAY.follow, dt)
    lag.current.x += (sway.x - lag.current.x) * k
    lag.current.z += (sway.z - lag.current.z) * k
    uniforms.uLockLag.value.set(lag.current.x, 0, lag.current.z).divideScalar(bindScale)
    uniforms.uLockTime.value = clock.elapsedTime
  }, FRAME_ORDER.avatar)

  return (
    <group ref={root} name="GattaAvatar">
      <primitive object={gltf.scene} />
    </group>
  )
}
