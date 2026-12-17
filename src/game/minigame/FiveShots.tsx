import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import { Vector3 } from 'three'
import { playSfx, type SfxKind } from '../../audio/sfx'
import { useGameStore } from '../../store/useGameStore'
import { AVATAR_CLIPS, dribbleBallY } from '../avatar/ballSocket'
import { playerState } from '../player/playerState'
import { BALL, FLOOR_TOP, HOOP } from '../world/court'
import { BasketDetector, DT, createBall, step, type Contact, type ContactKind, type Vec3 } from './ballPhysics'
import type { ShotsStep } from './fiveShots'
import { avatarLink, requestClip, shotCamera, shotRuntime } from './runtime'
import { SHOT, aimAssist, gaugeAt, launchVelocity, releasePoint, speedFactor, spotYaw, type Spot } from './shot'
import { FRAME_ORDER } from '../frameOrder'
import { useShots } from './useShots'

/** Seconds the feedback stays before the next spot (longer after a basket: Celebrate plays). */
const FEEDBACK_MADE = 1.9
const FEEDBACK_MISS = 1.3
/** A missed shot is settled at its first floor bounce, or after this long in the air. */
const MAX_FLIGHT = 4.5
/** The visual ball eases from the hand onto the physics ball over this time constant (s). */
const HANDOFF = 0.05

const SOUND: Record<ContactKind, SfxKind> = { floor: 'bounce', rim: 'rim', board: 'board', post: 'board' }

const tmp = new Vector3()
const tmp2 = new Vector3()

/** Where the shooting camera sits for a spot: behind the shooter, over the right shoulder. */
export function shotCameraFor(s: Spot, pos: Vector3, look: Vector3) {
  const dx = HOOP.x - s.x
  const dz = HOOP.z - s.z
  const d = Math.hypot(dx, dz)
  const fx = dx / d
  const fz = dz / d
  // right of a viewer looking along (fx, fz)
  const rx = -fz
  const rz = fx
  pos.set(s.x - fx * 3.3 + rx * 1.25, FLOOR_TOP + 2.6, s.z - fz * 3.3 + rz * 1.25)
  look.set(HOOP.x - fx * 0.6, HOOP.rimY - 0.55, HOOP.z - fz * 0.6)
}

/** Ball centre in the world when the avatar cannot hold it (procedural fallback): fixed offsets. */
function fallbackHold(local: readonly number[], out: Vector3) {
  const yaw = playerState.lockYaw ?? 0
  const c = Math.cos(yaw)
  const s = Math.sin(yaw)
  const [x, y, z] = local as [number, number, number]
  return out.set(playerState.position.x + x * c + z * s, playerState.position.y + y, playerState.position.z - x * s + z * c)
}

/**
 * 5 SHOTS controller: places the shooter, drives the avatar clips, carries the ball in the right
 * hand, lets it go at the Shoot clip's release time, runs the ball physics at a fixed step and
 * reports baskets and misses to the rules (useShots). Leaving the mini-game puts everything back.
 */
export function FiveShots() {
  const camera = useThree((s) => s.camera)
  const phase = useGameStore((s) => s.phase)
  const active = phase === 'minigame'
  const st = useRef({
    entry: new Vector3(),
    prevStep: null as ShotsStep | null,
    released: false,
    sinceRelease: 0,
    aimAtRelease: 0,
    acc: 0,
    flight: 0,
    feedback: 0,
    resolved: false,
    detector: new BasketDetector(),
    contacts: [] as ContactKind[],
    offset: new Vector3(),
    offsetAge: 0,
    dribbleT: 0,
    prevU: 0,
    spot: null as Spot | null,
  })

  const placeAt = (s: Spot) => {
    st.current.spot = s
    playerState.lockYaw = spotYaw(s)
    playerState.velocity = { x: 0, z: 0 }
    playerState.body?.setTranslation({ x: s.x, y: FLOOR_TOP + 0.02, z: s.z }, true)
    playerState.position.set(s.x, FLOOR_TOP + 0.02, s.z)
    shotCameraFor(s, shotCamera.pos, shotCamera.look)
  }

  const takeBall = () => {
    const r = st.current
    shotRuntime.ball = null
    shotRuntime.ballMode = 'hand'
    shotRuntime.spinRate = 0
    shotRuntime.chargeStart = -1
    shotRuntime.gauge = 0
    r.released = false
    r.resolved = false
    r.acc = 0
    r.flight = 0
    r.feedback = 0
    r.contacts = []
    r.detector = new BasketDetector()
  }

  // enter / leave
  useEffect(() => {
    if (!active) return
    const r = st.current
    r.entry.copy(playerState.position)
    useShots.getState().reset()
    r.prevStep = null
    shotCamera.active = true
    return () => {
      // back to town: ball on its rack, normal controls and camera, shooter where they pressed E
      shotRuntime.ballMode = 'rack'
      shotRuntime.ball = null
      shotRuntime.ballPos.set(...BALL.rest)
      shotRuntime.spinRate = 0
      shotRuntime.chargeStart = -1
      shotRuntime.gauge = 0
      shotRuntime.trauma = 0
      shotRuntime.hitStop = 0
      shotCamera.active = false
      requestClip(null)
      playerState.lockYaw = null
      playerState.body?.setTranslation({ x: r.entry.x, y: r.entry.y + 0.02, z: r.entry.z }, true)
      playerState.position.copy(r.entry)
    }
  }, [active])

  useFrame(({ clock }, rawDt) => {
    if (!active) return
    const r = st.current
    const dt = Math.min(rawDt, 0.1)
    const { game, dispatch } = useShots.getState()

    // ——— step transitions ———
    if (game.step !== r.prevStep) {
      const from = r.prevStep
      r.prevStep = game.step
      switch (game.step) {
        case 'intro':
          placeAt(game.spot)
          takeBall()
          requestClip('Dribble')
          break
        case 'ready':
          if (from !== 'intro') placeAt(game.spot)
          takeBall()
          requestClip('Dribble')
          break
        case 'charging':
          requestClip('AimShot')
          break
        case 'flight':
          r.released = false
          r.sinceRelease = 0
          r.aimAtRelease = shotRuntime.aim
          shotRuntime.chargeStart = -1
          requestClip('Shoot', true)
          break
        case 'feedback': {
          r.feedback = 0
          const kind = game.feedback?.kind
          if (kind === 'swish' || kind === 'rim') {
            requestClip('Celebrate', true)
            shotRuntime.netKickAt = clock.elapsedTime
            playSfx('net')
            if (kind === 'swish') {
              playSfx('crowd')
              shotRuntime.trauma = Math.max(shotRuntime.trauma, 0.5)
              shotRuntime.hitStop = 0.08
            } else {
              shotRuntime.trauma = Math.max(shotRuntime.trauma, 0.2)
            }
          } else {
            requestClip('BasketballIdle')
          }
          break
        }
        case 'done':
          requestClip('BasketballIdle')
          break
      }
    }

    // ——— aim from the cursor: yaw of the cursor ray vs. yaw towards the hoop ———
    tmp.set(shotRuntime.cursor.x, shotRuntime.cursor.y, 0.5).unproject(camera).sub(camera.position)
    const rayYaw = Math.atan2(tmp.x, tmp.z)
    const hoopYaw = Math.atan2(HOOP.x - camera.position.x, HOOP.z - camera.position.z)
    let aim = rayYaw - hoopYaw
    aim = Math.atan2(Math.sin(aim), Math.cos(aim))
    shotRuntime.aim = Math.max(-SHOT.maxAim, Math.min(SHOT.maxAim, aim))

    if (game.step === 'charging' && shotRuntime.chargeStart >= 0) {
      shotRuntime.gauge = gaugeAt((performance.now() - shotRuntime.chargeStart) / 1000)
    }

    // ——— the ball ———
    const hand = avatarLink.hand
    const socket = avatarLink.socket
    const held = (out: Vector3) => {
      if (hand && socket) {
        hand.updateWorldMatrix(true, false)
        return hand.localToWorld(out.copy(socket))
      }
      return fallbackHold(AVATAR_CLIPS.aimBall, out)
    }

    if (shotRuntime.ballMode === 'hand') {
      if (game.step === 'intro' || game.step === 'ready') {
        // dribble: x/z under the hand, height from the bounce curve in step with the clip
        r.dribbleT += dt
        const t = avatarLink.clipTime >= 0 && avatarLink.clip === 'Dribble' ? avatarLink.clipTime : r.dribbleT
        const u = (t % AVATAR_CLIPS.clips.Dribble.duration) / AVATAR_CLIPS.clips.Dribble.duration
        const p = hand && socket ? held(tmp2) : fallbackHold(AVATAR_CLIPS.dribble.ballAtTop, tmp2)
        const top = playerState.position.y + AVATAR_CLIPS.dribble.ballAtTop[1]!
        const y = dribbleBallY(u, p.y, top, FLOOR_TOP + BALL.r)
        if (r.prevU < AVATAR_CLIPS.dribble.floor && u >= AVATAR_CLIPS.dribble.floor) playSfx('bounce', 2.5)
        r.prevU = u
        shotRuntime.ballPos.set(p.x, y, p.z)
      } else {
        shotRuntime.ballPos.copy(held(tmp2))
      }
    }

    // release at the documented time of the Shoot clip (or the same time on the fallback avatar)
    if (game.step === 'flight' && !r.released) {
      r.sinceRelease += dt
      const t = avatarLink.clipTime >= 0 && avatarLink.clip === 'Shoot' ? avatarLink.clipTime : r.sinceRelease
      if (t >= AVATAR_CLIPS.shootRelease) {
        const spot = game.spot
        const pos = releasePoint(spot)
        const vel = launchVelocity(spot, speedFactor(game.lastGauge), aimAssist(r.aimAtRelease))
        shotRuntime.ball = createBall(pos, vel)
        shotRuntime.ballMode = 'free'
        r.released = true
        r.flight = 0
        // visual hand-off: start where the hand holds the ball, settle onto the physics ball
        r.offset.copy(shotRuntime.ballPos).sub(tmp.set(...pos))
        if (r.offset.length() > 0.5) r.offset.set(0, 0, 0)
        r.offsetAge = 0
        // backspin, as a real release
        tmp.set(vel[0], 0, vel[2]).normalize()
        shotRuntime.spinAxis.set(-tmp.z, 0, tmp.x)
        shotRuntime.spinRate = 12
      }
    }

    const ball = shotRuntime.ball
    if (ball && shotRuntime.ballMode === 'free') {
      if (shotRuntime.hitStop > 0) {
        shotRuntime.hitStop = Math.max(0, shotRuntime.hitStop - dt)
      } else {
        r.acc += dt
        r.flight += dt
        let floorHit = false
        const onContact = (c: Contact) => {
          r.contacts.push(c.kind)
          if (c.kind === 'floor') floorHit = true
          playSfx(SOUND[c.kind], c.speed)
          if (c.kind === 'rim') shotRuntime.netKickAt = Math.max(shotRuntime.netKickAt, clock.elapsedTime - 0.4)
        }
        while (r.acc >= DT) {
          r.acc -= DT
          const prev: Vec3 = [...ball.pos]
          step(ball, onContact)
          if (r.detector.update(prev, ball.pos) && !r.resolved && game.step === 'flight') {
            r.resolved = true
            const touched = r.contacts
            dispatch({ type: 'resolve', made: true, swish: !touched.includes('rim') && !touched.includes('board'), rim: touched.includes('rim') })
          }
        }
        if (!r.resolved && game.step === 'flight' && (floorHit || ball.asleep || r.flight > MAX_FLIGHT)) {
          r.resolved = true
          dispatch({ type: 'resolve', made: false, swish: false, rim: r.contacts.includes('rim') })
        }
        // spin: backspin in the air, rolling on the floor
        const onFloor = ball.pos[1] <= FLOOR_TOP + BALL.r + 0.01
        if (onFloor) {
          const v = Math.hypot(ball.vel[0], ball.vel[2])
          if (v > 0.01) shotRuntime.spinAxis.set(ball.vel[2], 0, -ball.vel[0]).normalize()
          shotRuntime.spinRate = v / BALL.r
        }
      }
      r.offsetAge += dt
      const k = Math.exp(-r.offsetAge / HANDOFF)
      shotRuntime.ballPos.set(ball.pos[0], ball.pos[1], ball.pos[2]).addScaledVector(r.offset, k)
    }

    // feedback → next spot (or the result)
    if (game.step === 'feedback') {
      r.feedback += dt
      const wait = game.feedback?.kind === 'miss' ? FEEDBACK_MISS : FEEDBACK_MADE
      if (r.feedback >= wait) dispatch({ type: 'next' })
    }

    shotRuntime.trauma = Math.max(0, shotRuntime.trauma - dt * 1.6)
  }, FRAME_ORDER.minigame)

  return null
}
