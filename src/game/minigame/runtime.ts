import { Vector3, type Object3D } from 'three'
import { BALL } from '../world/court'
import type { BallState } from './ballPhysics'
import { shotInput } from './shotInput'

export type BasketClip = 'BasketballIdle' | 'Dribble' | 'AimShot' | 'Shoot' | 'Celebrate'

/**
 * Per-frame state shared by the mini-game controller, the court (ball, net), the avatar and the
 * HUD gauge. Mutable on purpose: it changes every frame and must not re-render React.
 */
export const shotRuntime = {
  /** 'rack': ball on its stand. 'hand': follows the right-hand socket. 'free': physics. */
  ballMode: 'rack' as 'rack' | 'hand' | 'free',
  ballPos: new Vector3(...BALL.rest),
  /** Rolling/spinning of the ball (rad/s about an axis), applied by Court. */
  spinAxis: new Vector3(1, 0, 0),
  spinRate: 0,
  ball: null as BallState | null,
  /** The charge and the cursor, shared with the HUD (shotInput), and the aim error they give (rad). */
  get chargeStart() { return shotInput.chargeStart },
  set chargeStart(v: number) { shotInput.chargeStart = v },
  get gauge() { return shotInput.gauge },
  set gauge(v: number) { shotInput.gauge = v },
  cursor: shotInput.cursor,
  aim: 0,
  /** Clock time of the last basket (net reaction), or -Infinity. */
  netKickAt: -Infinity,
  /** Screen shake trauma 0..1 (decays), and remaining hit-stop (s). */
  trauma: 0,
  hitStop: 0,
}

/** Link to the loaded avatar rig: the right hand bone, its ball socket, and clip requests. */
export const avatarLink = {
  hand: null as Object3D | null,
  socket: null as Vector3 | null,
  /** Clip the mini-game wants (null = normal locomotion). */
  clip: null as BasketClip | null,
  /** Bumped to restart the requested clip (Shoot / Celebrate again). */
  clipSerial: 0,
  /** Time (s) of the requested clip as played, or -1 if the avatar cannot play it (fallback). */
  clipTime: -1,
}

export function requestClip(clip: BasketClip | null, restart = false) {
  if (avatarLink.clip === clip && !restart) return
  avatarLink.clip = clip
  avatarLink.clipSerial++
  avatarLink.clipTime = -1
}

/** Shooting camera: when active, CameraRig eases to `pos` looking at `look`. */
export const shotCamera = {
  active: false,
  pos: new Vector3(),
  look: new Vector3(),
}
