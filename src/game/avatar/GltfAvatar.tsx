import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import {
  AnimationClip, AnimationMixer, LoopOnce, Mesh, Quaternion, SkinnedMesh, Vector3,
  type AnimationAction, type Group, type Object3D,
} from 'three'
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { avatarLink, type BasketClip } from '../minigame/runtime'
import { dampFactor } from '../player/movement'
import { playerState } from '../player/playerState'
import { eyeOpenness } from './blink'
import { AVATAR, type Locomotion } from './characterConfig'
import { HAND_BONE, measureBallSocket } from './ballSocket'
import { applyGlasses } from './glasses'
import { LOCK_SWAY, createLockUniforms, patchLockSway, swayTarget } from './lockSway'
import { clipTimeScale, selectLocomotion } from './locomotion'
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

const GAITS: readonly Locomotion[] = ['Walk', 'Run']
const BASKET: readonly BasketClip[] = ['BasketballIdle', 'Dribble', 'AimShot', 'Shoot', 'Celebrate']
const ONE_SHOT: readonly BasketClip[] = ['Shoot', 'Celebrate']
/** Cross-fade into each basketball clip (s): the shot starts at once, the rest blends. */
const BASKET_FADE: Record<BasketClip, number> = { BasketballIdle: 0.25, Dribble: 0.2, AimShot: 0.12, Shoot: 0.05, Celebrate: 0.15 }

type Playing = { kind: 'loco'; state: Locomotion } | { kind: 'basket'; clip: BasketClip; serial: number }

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
  const actions: Record<Locomotion, AnimationAction> = { Idle: action('Idle'), Walk: action('Walk'), Run: action('Run') }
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
  let socket: Vector3 | null = null
  try {
    socket = basket.AimShot ? measureBallSocket(scene, animations) : null
  } catch {
    socket = null
  }
  const hand = scene.getObjectByName(HAND_BONE) ?? null
  const eyes = AVATAR.eyeBones.map((n) => scene.getObjectByName(n)).filter((b): b is Object3D => !!b)
  return { mixer, actions, basket, socket, hand, eyes, uniforms, bindScale }
}

const worldQ = new Quaternion()
const localVel = new Vector3()

export function GltfAvatar({ gltf }: { gltf: GLTF }) {
  const rig = useMemo(() => setupRig(gltf.scene, gltf.animations), [gltf])
  const root = useRef<Group>(null)
  const current = useRef<Playing>({ kind: 'loco', state: 'Idle' })
  const lag = useRef({ x: 0, z: 0 })

  useEffect(() => {
    current.current = { kind: 'loco', state: 'Idle' }
    rig.actions.Idle.reset().play()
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

  useFrame(({ clock }, dt) => {
    const { actions, basket, mixer, eyes, uniforms, bindScale } = rig
    const speed = playerState.speed
    const playing = current.current
    const actionOf = (p: Playing) => (p.kind === 'loco' ? actions[p.state] : basket[p.clip]!)
    const blendTo = (next: Playing, to: AnimationAction, fade: number) => {
      const from = actionOf(playing)
      to.reset().play()
      if (from !== to) from.crossFadeTo(to, fade, false)
      current.current = next
      if (root.current) root.current.userData.locomotion = next.kind === 'loco' ? next.state : next.clip
    }
    const want = avatarLink.clip
    const wanted = want ? basket[want] : undefined
    if (want && wanted) {
      // mini-game: play the requested basketball clip (restart when the serial changes)
      if (playing.kind !== 'basket' || playing.clip !== want || playing.serial !== avatarLink.clipSerial) {
        blendTo({ kind: 'basket', clip: want, serial: avatarLink.clipSerial }, wanted, BASKET_FADE[want])
      }
      wanted.timeScale = 1
      mixer.update(dt)
      avatarLink.clipTime = wanted.time
    } else {
      if (want) avatarLink.clipTime = -1 // this rig cannot play it: the mini-game uses its timers
      const prev = playing.kind === 'loco' ? playing.state : 'Idle'
      const next = selectLocomotion(speed, prev)
      if (playing.kind === 'basket') {
        blendTo({ kind: 'loco', state: next }, actions[next], AVATAR.crossFade)
      } else if (next !== prev) {
        const from = actions[prev]
        const to = actions[next]
        blendTo({ kind: 'loco', state: next }, to, AVATAR.crossFade)
        // Walk ↔ run: keep the foot phase so the blend does not scissor the legs.
        if (GAITS.includes(prev) && GAITS.includes(next)) {
          to.time = (from.time / from.getClip().duration) * to.getClip().duration
        }
      }
      actions[next].timeScale = clipTimeScale(next, speed)
      mixer.update(dt)
    }

    // Blink after the mixer, which rewrites every bone's scale from the clips.
    const open = eyeOpenness(clock.elapsedTime)
    for (const eye of eyes) eye.scale.y = open

    // Lock sway: tips trail the motion in avatar space, eased toward their target.
    const g = root.current
    if (g) {
      g.getWorldQuaternion(worldQ).invert()
      localVel.set(playerState.velocity.x, 0, playerState.velocity.z).applyQuaternion(worldQ)
      const target = swayTarget({ x: localVel.x, z: localVel.z })
      const k = dampFactor(LOCK_SWAY.follow, dt)
      lag.current.x += (target.x - lag.current.x) * k
      lag.current.z += (target.z - lag.current.z) * k
      uniforms.uLockLag.value.set(lag.current.x, 0, lag.current.z).divideScalar(bindScale)
    }
    uniforms.uLockTime.value = clock.elapsedTime
  }, -2) // before the mini-game (-1), which reads the posed hand to carry the ball

  return (
    <group ref={root} name="GattaAvatar">
      <primitive object={gltf.scene} />
    </group>
  )
}
