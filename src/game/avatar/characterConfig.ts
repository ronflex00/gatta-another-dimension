import { RUN_SPEED, WALK_SPEED } from '../player/movement'
import clips from './avatarClips.json'
import type { GlassesStyle } from './glasses'

export type Locomotion = 'Idle' | 'Walk' | 'Run'
export type Gait = 'Walk' | 'Run'

export interface GaitClip {
  /** Ground speed (m/s) at which the in-place loop's planted foot keeps pace with the ground. */
  speed: number
  /** Loop length (s). Every gait loop starts at the left heel strike (shared phase). */
  duration: number
  /** Cycle fractions where the swing foot passes the planted one: where a walk starts from idle. */
  passing: readonly number[]
}

/** Gait loops measured by the Blender build (tools/blender/retarget.py) and exported in avatarClips.json. */
export const GAIT: Record<Gait, GaitClip> = {
  Walk: { ...clips.locomotion.Walk, duration: clips.clips.Walk.duration },
  Run: { ...clips.locomotion.Run, duration: clips.clips.Run.duration },
}

/**
 * Runtime contract of the generated avatar (tools/blender/build_avatar.py --rig).
 * avatarAsset.test.ts checks the shipped GLB against it.
 */
export const AVATAR = {
  url: '/models/gatta-avatar.glb',
  /** Load order: the avatar (MPFB base), then the previous one kept as a fallback, then the procedural one. */
  urls: ['/models/gatta-avatar.glb', '/models/gatta-avatar-legacy.glb'],
  clips: { Idle: 'Idle', Walk: 'Walk', Run: 'Run' } satisfies Record<Locomotion, string>,
  /** Speed thresholds (m/s) with hysteresis for the dominant state (debug, tests). */
  thresholds: {
    walkEnter: 0.35,
    walkExit: 0.2,
    runEnter: (WALK_SPEED + RUN_SPEED) / 2 + 0.3,
    runExit: (WALK_SPEED + RUN_SPEED) / 2 - 0.3,
  },
  crossFade: 0.22, // s, basketball layer in and out
  timeScale: { min: 0.6, max: 1.5 },
  eyeBones: ['Eye_L', 'Eye_R'] as const,
  lockMaterial: 'toon_locks',
  /** Glasses worn in game: 'clear' (default), 'sun' (sunglasses) or 'none'. */
  glasses: 'clear' as GlassesStyle,
} as const
