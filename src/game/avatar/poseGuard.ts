import type { Object3D } from 'three'

/**
 * three.js's AnimationMixer writes a bone only when its animated value changed since the last frame
 * (PropertyMixer.apply). On a held keyframe (the flight of the Shoot clip, a clamped one-shot clip) it
 * leaves the bone alone, so a procedural pass applied after the mixer (leg IK, pelvis drop, look-at)
 * lands on top of its own result of the previous frame and keeps going: the legs twisted further every
 * frame. The guard keeps the pose the mixer produced and puts it back before the next update.
 */
export function createPoseGuard(bones: readonly Object3D[]) {
  const saved = bones.map((b) => ({ b, q: b.quaternion.clone(), p: b.position.clone() }))
  return {
    /** Right after mixer.update: the animated pose, before any procedural edit. */
    capture() {
      for (const s of saved) {
        s.q.copy(s.b.quaternion)
        s.p.copy(s.b.position)
      }
    },
    /** Right before mixer.update: drop last frame's procedural edits. */
    restore() {
      for (const s of saved) {
        s.b.quaternion.copy(s.q)
        s.b.position.copy(s.p)
      }
    },
  }
}
