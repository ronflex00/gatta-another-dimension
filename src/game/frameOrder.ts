/**
 * Order of the per-frame updates (R3F runs lower priorities first; all negative, so R3F still renders).
 * The player must face its motion before the avatar poses: the avatar's feet pass reads the body's
 * world heading to hold planted feet, and a heading set after it would turn them a frame late.
 */
export const FRAME_ORDER = {
  physics: -50, // Rapier step + interpolated body transforms
  player: -3, // facing, zones
  avatar: -2, // mixer, lean, look-at, foot lock + leg IK
  minigame: -1, // reads the posed hand to carry the ball
} as const
