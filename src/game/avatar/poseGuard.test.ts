import { describe, expect, it } from 'vitest'
import { AnimationClip, AnimationMixer, Bone, Group, LoopOnce, Quaternion, QuaternionKeyframeTrack, Vector3, VectorKeyframeTrack } from 'three'
import { createPoseGuard } from './poseGuard'

/** A bone animated by a clip that holds one value for its first second (like the flight of the Shoot clip). */
function heldRig() {
  const root = new Group()
  const bone = new Bone()
  bone.name = 'Knee'
  root.add(bone)
  const q = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), 0.5)
  const clip = new AnimationClip('Hold', 2, [
    new QuaternionKeyframeTrack('Knee.quaternion', [0, 1, 2], [...q.toArray(), ...q.toArray(), 0, 0, 0, 1]),
    new VectorKeyframeTrack('Knee.position', [0, 1, 2], [0, 1, 0, 0, 1, 0, 0, 0.5, 0]),
  ])
  const mixer = new AnimationMixer(root)
  const a = mixer.clipAction(clip)
  a.setLoop(LoopOnce, 1)
  a.clampWhenFinished = true
  a.play()
  return { mixer, bone, q }
}

/** A procedural pass (like the leg IK) that turns the bone a little further each frame. */
const ik = (bone: Bone) => {
  bone.quaternion.multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), 0.2))
  bone.position.y -= 0.1
}

describe('poseGuard', () => {
  it('three.js leaves a held bone alone, so edits made after the mixer pile up without the guard', () => {
    const { mixer, bone, q } = heldRig()
    for (let i = 0; i < 10; i++) {
      mixer.update(1 / 60)
      ik(bone)
    }
    // the documented hazard the guard exists for: ten frames of IK on top of each other
    expect(bone.quaternion.angleTo(q)).toBeGreaterThan(1.5)
  })

  it('restores the animated pose before each mixer update, so the edit applies once per frame', () => {
    const { mixer, bone, q } = heldRig()
    const guard = createPoseGuard([bone])
    for (let i = 0; i < 10; i++) {
      guard.restore()
      mixer.update(1 / 60)
      guard.capture()
      ik(bone)
    }
    expect(bone.quaternion.angleTo(q)).toBeCloseTo(0.2, 5)
    expect(bone.position.y).toBeCloseTo(0.9, 5)
  })

  it('still follows the clip once the held keyframe ends', () => {
    const { mixer, bone } = heldRig()
    const guard = createPoseGuard([bone])
    for (let i = 0; i < 150; i++) {
      guard.restore()
      mixer.update(1 / 60)
      guard.capture()
      ik(bone)
    }
    guard.restore()
    expect(bone.quaternion.angleTo(new Quaternion())).toBeLessThan(1e-4) // the clamped end pose
    expect(bone.position.y).toBeCloseTo(0.5, 5)
  })
})
