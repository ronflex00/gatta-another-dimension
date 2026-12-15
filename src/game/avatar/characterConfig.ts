import { RUN_SPEED, WALK_SPEED } from '../player/movement'
import type { GlassesStyle } from './glasses'

export type Locomotion = 'Idle' | 'Walk' | 'Run'

/**
 * Runtime contract of the generated avatar (tools/blender/build_avatar.py --rig).
 * avatarAsset.test.ts checks the shipped GLB against it.
 */
export const AVATAR = {
  url: '/models/gatta-avatar.glb',
  clips: { Idle: 'Idle', Walk: 'Walk', Run: 'Run' } satisfies Record<Locomotion, string>,
  /** Ground speed (m/s) at which each clip's planted foot does not slide, measured on the GLB. */
  naturalSpeed: { Walk: 3.37, Run: 5.44 },
  /** Speed thresholds (m/s) with hysteresis so the state never flickers. */
  thresholds: {
    walkEnter: 0.35,
    walkExit: 0.2,
    runEnter: (WALK_SPEED + RUN_SPEED) / 2 + 0.3,
    runExit: (WALK_SPEED + RUN_SPEED) / 2 - 0.3,
  },
  crossFade: 0.22, // s
  timeScale: { min: 0.5, max: 1.6 },
  eyeBones: ['Eye_L', 'Eye_R'] as const,
  lockMaterial: 'toon_locks',
  /** Glasses worn in game: 'clear' (default), 'sun' (sunglasses) or 'none'. */
  glasses: 'clear' as GlassesStyle,
} as const
