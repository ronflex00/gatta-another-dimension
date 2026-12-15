import { AnimationClip, AnimationMixer, Matrix4, Vector3, type Object3D } from 'three'
import { BALL } from '../world/court'
import clips from './avatarClips.json'

/**
 * Timings and ball anchors written by tools/blender/build_avatar.py (--clips-json) next to the GLB.
 * Positions are in the avatar's own space (glTF axes: y up, +z forward, feet at y = 0).
 * - shootRelease: time (s) in the Shoot clip at which the ball leaves the right hand.
 * - aimBall / releaseBall: ball centre at AimShot t = 0 and at the release.
 * - dribble.letGo / dribble.floor: fractions of the Dribble cycle where the hand stops pushing
 *   and where the ball meets the floor.
 */
export const AVATAR_CLIPS = clips

export const HAND_BONE = 'Hand_R'

/**
 * Ball centre in the right hand bone's local space, measured on the loaded rig at AimShot t = 0.
 * The same socket holds the ball in Dribble, AimShot and Shoot (until the release).
 */
export function measureBallSocket(root: Object3D, animations: AnimationClip[]): Vector3 {
  const clip = AnimationClip.findByName(animations, 'AimShot')
  const hand = root.getObjectByName(HAND_BONE)
  if (!clip || !hand) throw new Error('Avatar is missing the AimShot clip or the Hand_R bone')
  const mixer = new AnimationMixer(root)
  mixer.clipAction(clip).play()
  mixer.update(0)
  root.updateMatrixWorld(true)
  // hand matrix relative to the avatar root, whatever the root's own placement
  const rel = new Matrix4().copy(root.matrixWorld).invert().multiply(hand.matrixWorld)
  const local = new Vector3().fromArray(AVATAR_CLIPS.aimBall).applyMatrix4(rel.invert())
  mixer.stopAllAction()
  mixer.uncacheRoot(root)
  return local
}

/**
 * Height of the dribbled ball for cycle fraction u in [0, 1). x/z follow the hand socket; the
 * ball rides in the hand while the hand is lower than its free bounce (the push), then falls,
 * meets the floor at `dribble.floor` and rises back into the hand at the end of the cycle.
 */
export function dribbleBallY(u: number, handY: number, topY: number, floorY = BALL.r): number {
  const f = AVATAR_CLIPS.dribble.floor
  const w = u - Math.floor(u)
  const g = w < f ? 1 - (w / f) ** 2 : 1 - ((1 - w) / (1 - f)) ** 2
  const free = floorY + (topY - floorY) * g
  return Math.max(floorY, Math.min(handY, free))
}
