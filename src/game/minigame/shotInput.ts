/**
 * What the 5 SHOTS HUD (main chunk) and the 3D scene share: the shot charge and the aim cursor. Kept apart
 * from `shotRuntime`, which holds three.js vectors and belongs to the 3D chunk.
 */
export const shotInput = {
  /** performance.now() when the button went down (-1 when not charging), and the gauge shown. */
  chargeStart: -1,
  gauge: 0,
  /** Cursor in normalized device coordinates (the HUD writes it). */
  cursor: { x: 0, y: 0 },
}
