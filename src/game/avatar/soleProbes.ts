import { SkinnedMesh, Vector3, type Object3D } from 'three'

/** Material of the sneaker soles in the avatar GLB (the build joins meshes per material). */
export const SOLE_MATERIAL = 'toon_shoe_sole'

/**
 * Where each sneaker really touches the floor, in its foot bone's space: the heel (rear end of the
 * flat bottom: strike, foot flat) and the front end of the flat bottom, where the rigid shoe pivots
 * when the heel lifts (its toe is sprung up and never carries the body). Measured on the skinned sole
 * of a scene in its rest pose (as loaded, before any clip), floor at the scene origin's height, +Z
 * forward, left foot on +X. Returns [left, right] as [heel, pivot], or null for a GLB without a
 * separate sole (the older avatar), which keeps fixed probes.
 */
export function measureSoleProbes(scene: Object3D): [[Vector3, Vector3], [Vector3, Vector3]] | null {
  let sole: SkinnedMesh | undefined
  scene.traverse((o) => {
    if (!sole && o instanceof SkinnedMesh && !Array.isArray(o.material) && o.material.name === SOLE_MATERIAL) sole = o
  })
  const feet = (['L', 'R'] as const).map((s) => scene.getObjectByName(`Foot_${s}`))
  if (!sole || !feet[0] || !feet[1]) return null
  scene.updateMatrixWorld(true)
  sole.skeleton.update()
  // in the avatar's own space (the scene may already sit in a moved, turned parent)
  const pos = sole.geometry.getAttribute('position')
  const flat: [Vector3[], Vector3[]] = [[], []]
  for (let k = 0; k < pos.count; k++) {
    const p = scene.worldToLocal(sole.localToWorld(sole.getVertexPosition(k, new Vector3())))
    if (p.y < 0.003) flat[p.x > 0 ? 0 : 1].push(p)
  }
  if (!flat[0].length || !flat[1].length) return null
  const ends = (pts: Vector3[], foot: Object3D): [Vector3, Vector3] => {
    const heel = pts.reduce((m, v) => (v.z < m.z ? v : m))
    const pivot = pts.reduce((m, v) => (v.z > m.z ? v : m))
    return [foot.worldToLocal(scene.localToWorld(heel.clone())), foot.worldToLocal(scene.localToWorld(pivot.clone()))]
  }
  return [ends(flat[0], feet[0]), ends(flat[1], feet[1])]
}
