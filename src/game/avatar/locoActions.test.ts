import { AnimationClip, AnimationMixer, NumberKeyframeTrack, Object3D } from 'three'
import { describe, expect, it } from 'vitest'
import { startLocomotion } from './locoActions'

const clip = (name: string) => new AnimationClip(name, 1, [new NumberKeyframeTrack('.position[x]', [0, 1], [0, 1])])

describe('startLocomotion', () => {
  it('runs the three loops again after the mixer was stopped (React StrictMode remount)', () => {
    const mixer = new AnimationMixer(new Object3D())
    const loco = { Idle: mixer.clipAction(clip('Idle')), Walk: mixer.clipAction(clip('Walk')), Run: mixer.clipAction(clip('Run')) }
    startLocomotion(loco)
    mixer.stopAllAction() // the effect cleanup of the first mount
    startLocomotion(loco)
    for (const a of Object.values(loco)) expect(a.isScheduled() && a.enabled && !a.paused).toBe(true)
    // the gaits are driven by a shared phase, not by the mixer clock
    expect(loco.Walk.timeScale).toBe(0)
    expect(loco.Run.timeScale).toBe(0)
    expect(loco.Idle.timeScale).toBe(1)
  })
})
