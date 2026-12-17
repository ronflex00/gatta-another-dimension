/**
 * Level of detail for the avatar seen from far away (wide shots, cinematics): a light version of the
 * locks (Locks_Far, same bones) replaces the full one, and the small details (folds, laces, face
 * lines) are hidden. Switches with a dead band so it never flickers on the boundary.
 */
export const LOD = {
  /** Camera distance (m) beyond which the light version is shown (the orbit zooms out to ~12 m). */
  far: 9.5,
  /** Distance (m) under which the full version comes back. */
  near: 8,
} as const

export type LodLevel = 'near' | 'far'

export function selectLod(distance: number, current: LodLevel): LodLevel {
  if (current === 'near') return distance > LOD.far ? 'far' : 'near'
  return distance < LOD.near ? 'near' : 'far'
}

/**
 * Details too small to read from far away. The GLB holds one skinned mesh with a primitive per
 * material (build_avatar.py), so the parts are told apart by their material.
 */
const FAR_HIDDEN = new Set([
  'toon_top_ink_fold', 'toon_bottom_jogger_fold', 'toon_top_ink_line', 'toon_shoe_lace',
  // MPFB-based avatar (tools/blender/build_avatar_human.py): drawn folds, placket and snaps
  'toon_top_sleeve_fold', 'toon_top_wool_fold', 'toon_bottom_cargo_fold', 'toon_acc_snap',
])
export const LOCKS_NEAR = 'toon_locks'
export const LOCKS_FAR = 'toon_locks_far'

/** Whether the level of detail decides this primitive's visibility (others, e.g. glasses lenses, are left alone). */
export const lodManaged = (materialName: string) =>
  materialName === LOCKS_NEAR || materialName === LOCKS_FAR || FAR_HIDDEN.has(materialName)

/** Whether a primitive of the avatar, by its material, is drawn at this level. */
export function lodVisible(materialName: string, level: LodLevel): boolean {
  if (materialName === LOCKS_FAR) return level === 'far'
  if (materialName === LOCKS_NEAR) return level === 'near'
  return level === 'near' || !FAR_HIDDEN.has(materialName)
}
