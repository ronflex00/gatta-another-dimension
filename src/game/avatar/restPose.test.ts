import { describe, expect, it } from 'vitest'
import { Bone, Group } from 'three'
import { restorePose } from './restPose'

function rig() {
  const root = new Group()
  const hip = new Bone(); hip.name = 'Hip'; hip.position.set(0, 1, 0)
  const knee = new Bone(); knee.name = 'Knee'; knee.position.set(0, -0.45, 0)
  root.add(hip); hip.add(knee)
  return { root, hip, knee }
}

describe('restorePose', () => {
  it('remembers the pose the first time, and puts every node back in it the next times', () => {
    const { root, hip, knee } = rig()
    restorePose(root)
    // a frame of animation and IK moves the bones
    hip.position.set(0.1, 0.9, 0.05)
    knee.rotation.set(0.8, 0, 0.1)
    knee.scale.set(1, 1.1, 1)
    restorePose(root)
    expect(hip.position.toArray()).toEqual([0, 1, 0])
    expect(knee.quaternion.toArray()).toEqual([0, 0, 0, 1])
    expect(knee.scale.toArray()).toEqual([1, 1, 1])
  })

  it('updates the world matrices, so what is measured next is the rest pose', () => {
    const { root, hip, knee } = rig()
    restorePose(root)
    hip.position.y = 0.7
    root.updateWorldMatrix(true, true)
    restorePose(root)
    expect(knee.getWorldPosition(hip.position.clone()).y).toBeCloseTo(0.55)
  })
})
