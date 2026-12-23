import type { Object3D, Quaternion, Vector3 } from 'three'

type Snapshot = { node: Object3D; p: Vector3; q: Quaternion; s: Vector3 }[]

/**
 * The loaded avatar scene is shared across mounts (Pause → Accueil → Explorer mounts the world again),
 * and keeps the pose its last frame left. The rig measures rest lengths and sole heights from the scene,
 * so it must see the rest pose: the first call remembers every node's local transform, later calls put
 * them back (and update the world matrices).
 */
export function restorePose(scene: Object3D): void {
  const saved = scene.userData.restPose as Snapshot | undefined
  if (!saved) {
    const snap: Snapshot = []
    scene.traverse((node) => snap.push({ node, p: node.position.clone(), q: node.quaternion.clone(), s: node.scale.clone() }))
    scene.userData.restPose = snap
    return
  }
  for (const { node, p, q, s } of saved) {
    node.position.copy(p)
    node.quaternion.copy(q)
    node.scale.copy(s)
  }
  scene.updateWorldMatrix(true, true)
}
