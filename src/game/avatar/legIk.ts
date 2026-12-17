import { Quaternion, Vector3, type Object3D } from 'three'

const H = new Vector3()
const K = new Vector3()
const A = new Vector3()
const dir = new Vector3()
const perp = new Vector3()
const K2 = new Vector3()
const from = new Vector3()
const to = new Vector3()
const qa = new Quaternion()
const qp = new Quaternion()
const footQ = new Quaternion()

/** Rotates `bone` in world space so that its child at `tip` points along `want` (both from `base`). */
function aim(bone: Object3D, base: Vector3, tip: Vector3, want: Vector3) {
  from.subVectors(tip, base).normalize()
  to.copy(want).normalize()
  qa.setFromUnitVectors(from, to) // world-space delta
  bone.parent!.getWorldQuaternion(qp)
  const world = bone.getWorldQuaternion(new Quaternion())
  bone.quaternion.copy(qp.invert().multiply(qa.multiply(world)))
  bone.updateWorldMatrix(false, true)
}

/**
 * Two-bone IK for a leg: moves `ankle` (child of `knee`, child of `hip`) onto `target`, keeping
 * the bone lengths, the knee in its animated bending plane and the foot's world orientation.
 * Matrices of the chain must be up to date; they are updated on return.
 */
export function solveLeg(hip: Object3D, knee: Object3D, ankle: Object3D, target: Vector3) {
  hip.getWorldPosition(H)
  knee.getWorldPosition(K)
  ankle.getWorldPosition(A)
  ankle.getWorldQuaternion(footQ)
  const a = K.distanceTo(H)
  const b = A.distanceTo(K)
  dir.subVectors(target, H)
  const want = dir.length()
  if (want < 1e-6 || a < 1e-6 || b < 1e-6) return
  dir.divideScalar(want)
  const c = Math.min(Math.max(want, Math.abs(a - b) + 1e-4), a + b - 1e-6)
  // knee stays on the side it was animated on: the part of hip→knee across the new hip→target line
  perp.subVectors(K, H)
  perp.addScaledVector(dir, -perp.dot(dir))
  if (perp.lengthSq() < 1e-10) perp.set(0, 0, 1).addScaledVector(dir, -dir.z)
  perp.normalize()
  const cosA = Math.min(1, Math.max(-1, (a * a + c * c - b * b) / (2 * a * c)))
  const sinA = Math.sqrt(1 - cosA * cosA)
  K2.copy(H).addScaledVector(dir, a * cosA).addScaledVector(perp, a * sinA)

  aim(hip, H, K, K2.clone().sub(H))
  knee.getWorldPosition(K)
  ankle.getWorldPosition(A)
  const goal = H.clone().addScaledVector(dir, c)
  aim(knee, K, A, goal.sub(K))
  // the foot keeps its animated world orientation
  ankle.parent!.getWorldQuaternion(qp)
  ankle.quaternion.copy(qp.invert().multiply(footQ))
  ankle.updateWorldMatrix(false, true)
}

/** Largest drop of the hips the feet pass may ask for (m): beyond it the leg stays short of its target. */
export const PELVIS_DROP_MAX = 0.08
/** Fraction of the full leg length the IK aims for after a drop: a leg never locks straight. */
const REACH = 0.98

/**
 * How far to lower the hips (along `up`, world) so that every leg reaches its ankle target: for each
 * [hip, target], the hip moves down until the target is at REACH x `leg` from it. 0 when all reach.
 */
export function pelvisDrop(legs: readonly (readonly [Vector3, Vector3])[], leg: number, up: Vector3): number {
  const L = leg * REACH
  let drop = 0
  for (const [hip, target] of legs) {
    const d = dir.subVectors(target, hip)
    const v = d.dot(up) // negative: the target is below the hip
    const h2 = d.lengthSq() - v * v
    if (h2 + v * v <= L * L) continue
    // |d + drop·up| = L  →  v + drop = -sqrt(L² - h²)
    const need = h2 >= L * L ? PELVIS_DROP_MAX : -v - Math.sqrt(L * L - h2)
    drop = Math.max(drop, need)
  }
  return Math.min(drop, PELVIS_DROP_MAX)
}
