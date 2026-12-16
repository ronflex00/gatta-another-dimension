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
import { AVATAR, GAIT, type Locomotion } from './characterConfig'
import { HAND_BONE, measureBallSocket } from './ballSocket'
import { applyGlasses } from './glasses'
import { LOCK_SWAY, createLockUniforms, patchLockSway, swayTarget } from './lockSway'
import { createFootLock, updateFootLock } from './footLock'
import { solveLeg } from './legIk'
import { startLocomotion } from './locoActions'
import { advancePhase, blendForSpeed, selectLocomotion, startPhase } from './locomotion'
import { OUTLINE_NAME, createOutlineMaterial, toonify } from './toonify'

let pending: Promise<GLTF> | null = null

/** Loads the avatar once (cached promise, shared by the preload and the player). */
export function loadAvatar(): Promise<GLTF> {
  pending ??= new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(AVATAR.url)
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
  toonify(scene)
  applyGlasses(scene, AVATAR.glasses)
  let uniforms = createLockUniforms()
  let bindScale = 1
  scene.traverse((o) => {
    if (!(o instanceof Mesh)) return
    // Skinned parts move well beyond their bind-pose bounds while walking.
    o.frustumCulled = false
    if (!(o instanceof SkinnedMesh) || Array.isArray(o.material) || o.material.name !== AVATAR.lockMaterial) return
    uniforms = patchLockSway(o.material, uniforms)
    const shell = o.children.find((c): c is Mesh => c instanceof Mesh && c.name === OUTLINE_NAME)
    if (shell && !Array.isArray(shell.material) && !shell.material.userData.lockSway) {
      const m = createOutlineMaterial()
      patchLockSway(m, uniforms)
      shell.material = m
    }
    // Quantized meshes carry a scale in their bind matrix: the shader offset lives in that space.
    bindScale = new Vector3().setFromMatrixScale(o.bindMatrix).x || 1
  })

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
  return { mixer, loco, basket, socket, hand, eyes, neck, head, uniforms, bindScale, legs }
}

/** Sole probes of each foot (heel, ball of the foot) in the foot bone's space, from the bind pose. */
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
  const legs = (['L', 'R'] as const).map((side) => {
    const hip = scene.getObjectByName(`UpperLeg_${side}`)
    const knee = scene.getObjectByName(`LowerLeg_${side}`)
    const foot = scene.getObjectByName(`Foot_${side}`)
    if (!hip || !knee || !foot) return null
    const ankle = foot.getWorldPosition(new Vector3())
    const probes = SOLE.map(([x, y, z]) => foot.worldToLocal(ankle.clone().add(new Vector3(x, y, z))))
    // the higher of heel and ball in the bind pose: a sole at this height stands on the floor
    const restSole = ankle.y - origin.y + Math.max(...SOLE.map(([, y]) => y))
    return { hip, knee, foot, probes, restSole, lock: createFootLock() }
  })
  return legs[0] && legs[1] ? [legs[0], legs[1]] as const : null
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
const targetW = new Vector3()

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
    hasRoot: false, rootX: 0, rootZ: 0,
  })

  useEffect(() => {
    const s = st.current
    s.phase = 0
    s.wasIdle = true
    s.basketW = 0
    s.basketClip = null
    startLocomotion(rig.loco)
    s.hasRoot = false
    for (const leg of rig.legs ?? []) Object.assign(leg.lock, createFootLock())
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
    mixer.update(dt)
    if (want && wanted) avatarLink.clipTime = wanted.time

    s.dominant = selectLocomotion(speed, s.dominant)
    if (g) g.userData.locomotion = s.basketW > 0.5 && s.basketClip ? s.basketClip : s.dominant

    // Blink after the mixer, which rewrites every bone's scale from the clips.
    const open = eyeOpenness(clock.elapsedTime)
    for (const eye of eyes) eye.scale.y = open

    if (!g) return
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
      s.hasRoot = true
      s.rootX = rootPos.x
      s.rootZ = rootPos.z
      const [l, r] = rig.legs
      for (const [leg, other] of [[l, r], [r, l]] as const) {
        leg.foot.getWorldPosition(ankleW)
        heelW.copy(leg.probes[0]!).applyMatrix4(leg.foot.matrixWorld)
        ballW.copy(leg.probes[1]!).applyMatrix4(leg.foot.matrixWorld)
        const t = updateFootLock(leg.lock, {
          ankle: ankleW, heel: heelW, ball: ballW, ground: rootPos.y + leg.restSole, bodySpeed: speed,
          otherStepping: other.lock.stepping, teleported, dt,
        })
        if (t.weight > 1e-3) solveLeg(leg.hip, leg.knee, leg.foot, targetW.set(t.x, t.y, t.z))
      }
    }

    // Lock sway: tips trail the motion in avatar space, eased toward their target.
    g.getWorldQuaternion(worldQ).invert()
    localVel.set(playerState.velocity.x, 0, playerState.velocity.z).applyQuaternion(worldQ)
    const sway = swayTarget({ x: localVel.x, z: localVel.z })
    const k = dampFactor(LOCK_SWAY.follow, dt)
    lag.current.x += (sway.x - lag.current.x) * k
    lag.current.z += (sway.z - lag.current.z) * k
    uniforms.uLockLag.value.set(lag.current.x, 0, lag.current.z).divideScalar(bindScale)
    uniforms.uLockTime.value = clock.elapsedTime
  }, -2) // before the mini-game (-1), which reads the posed hand to carry the ball

  return (
    <group ref={root} name="GattaAvatar">
      <primitive object={gltf.scene} />
    </group>
  )
}
