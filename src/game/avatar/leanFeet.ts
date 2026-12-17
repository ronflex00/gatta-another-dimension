import { Quaternion, Vector3, type Object3D } from 'three'

/**
 * The avatar leans as a whole (forward when it accelerates, into a turn) about its root, which sits
 * on the floor between the feet. The feet must not lean with it: a tilted rigid sneaker digs its toe
 * or its edge into the ground. These helpers take the lean back out of a foot; the leg IK then joins
 * the leaning hips to it.
 */

const tmp = new Quaternion()

/**
 * World-space rotation that cancels the lean `lean` (the root's local rotation) of an avatar whose
 * parent has world rotation `parent`: P · L⁻¹ · P⁻¹.
 */
export function leanUndo(parent: Quaternion, lean: Quaternion, out: Quaternion): Quaternion {
  tmp.copy(parent).invert()
  return out.copy(parent).multiply(lean.clone().invert()).multiply(tmp)
}

const parentQ = new Quaternion()
const footQ = new Quaternion()

/**
 * Turns `foot` (its world orientation) back to the unleaned pose and returns where its ankle would be
 * without the lean (rotated back about the root `origin`): the IK target. Matrices of the foot must be
 * up to date; they are updated on return.
 */
export function unleanFoot(foot: Object3D, origin: Vector3, undo: Quaternion, out = new Vector3()): Vector3 {
  foot.getWorldPosition(out)
  unleanPoint(out, origin, undo)
  foot.getWorldQuaternion(footQ).premultiply(undo)
  foot.parent!.getWorldQuaternion(parentQ)
  foot.quaternion.copy(parentQ.invert().multiply(footQ))
  foot.updateWorldMatrix(false, true)
  return out
}

/** A world point as it would be without the lean: rotated back about the root `origin`. */
export function unleanPoint(p: Vector3, origin: Vector3, undo: Quaternion): Vector3 {
  return p.sub(origin).applyQuaternion(undo).add(origin)
}
