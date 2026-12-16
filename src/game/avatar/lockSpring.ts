import { Vector3 } from 'three'

/**
 * Spring physics for the lock bundles: each bundle is a chain of joints (root on the scalp, tip at the
 * end) simulated as particles. Every joint is pulled back toward its place in the rest shape (which
 * moves with the head), keeps its distance to its parent, carries inertia, is damped, and is pushed out
 * of the collision spheres (head, neck, shoulders). Gravity only acts on top of the rest shape when the
 * head tilts: the authored shape is already the one the locks take hanging from an upright head.
 */
export const LOCK_SPRING = {
  /** Pull toward the rest shape per joint, 1/s² (the root joint is pinned). Softer toward the tip. */
  stiffness: [0, 380, 220, 120],
  /** Damping of the motion relative to the rest shape, 1/s. */
  damping: 12,
  /** Air drag on the absolute motion, 1/s: the tips trail a little while running. */
  drag: 0.3,
  /** Furthest each joint may stray from its rest place, m: heavy locks swing, they never flip over. */
  maxDev: [0, 0.05, 0.09, 0.13],
  /** Gravity felt beyond the rest shape when the head tilts, m/s². */
  gravity: 6,
  substep: 1 / 120,
  maxDt: 1 / 15,
  /** A root jump larger than this (m) is a teleport: the chain snaps to its rest shape. */
  teleport: 0.6,
} as const

export interface Sphere {
  c: Vector3
  r: number
}

export interface Chain {
  pos: Vector3[]
  vel: Vector3[]
  /** Rest shape of the previous step (world). */
  rest: Vector3[]
  len: number[]
}

export function createChain(rest: readonly Vector3[]): Chain {
  return {
    pos: rest.map((p) => p.clone()),
    vel: rest.map(() => new Vector3()),
    rest: rest.map((p) => p.clone()),
    len: rest.map((p, i) => (i === 0 ? 0 : p.distanceTo(rest[i - 1]!))),
  }
}

export function resetChain(ch: Chain, rest: readonly Vector3[]) {
  rest.forEach((p, i) => {
    ch.pos[i]!.copy(p)
    ch.vel[i]!.set(0, 0, 0)
    ch.rest[i]!.copy(p)
  })
}

const WORLD_UP = new Vector3(0, 1, 0)
const grav = new Vector3()
const target = new Vector3()
const restVel = new Vector3()
const acc = new Vector3()
const rel = new Vector3()
const prev: Vector3[] = []

/**
 * Advances the chain by `dt` seconds. `rest` is the rest shape for this frame in world space, `up` the
 * head's up axis in world space (the up the rest shape was authored with).
 */
export function stepChain(ch: Chain, rest: readonly Vector3[], up: Vector3, colliders: readonly Sphere[], dt: number) {
  const n = ch.pos.length
  if (rest[0]!.distanceTo(ch.rest[0]!) > LOCK_SPRING.teleport || !(dt > 0)) {
    resetChain(ch, rest)
    return
  }
  const span = Math.min(dt, LOCK_SPRING.maxDt)
  const steps = Math.max(1, Math.ceil(span / LOCK_SPRING.substep - 1e-9))
  const h = span / steps
  grav.copy(up).sub(WORLD_UP).multiplyScalar(LOCK_SPRING.gravity)
  while (prev.length < n) prev.push(new Vector3())

  for (let s = 1; s <= steps; s++) {
    const t = s / steps
    ch.pos[0]!.lerpVectors(ch.rest[0]!, rest[0]!, t)
    for (let i = 1; i < n; i++) {
      const p = ch.pos[i]!
      const v = ch.vel[i]!
      target.lerpVectors(ch.rest[i]!, rest[i]!, t)
      restVel.subVectors(rest[i]!, ch.rest[i]!).divideScalar(span)
      acc.subVectors(target, p).multiplyScalar(LOCK_SPRING.stiffness[i] ?? LOCK_SPRING.stiffness[3])
      acc.add(grav)
      acc.addScaledVector(rel.subVectors(v, restVel), -LOCK_SPRING.damping)
      acc.addScaledVector(v, -LOCK_SPRING.drag)
      prev[i]!.copy(p)
      v.addScaledVector(acc, h)
      p.addScaledVector(v, h)
    }
    // constraints, root to tip: segment length, the swing cap, then out of every collider
    for (let i = 1; i < n; i++) {
      const p = ch.pos[i]!
      const parent = ch.pos[i - 1]!
      rel.subVectors(p, parent)
      const d = rel.length()
      if (d > 1e-9) p.copy(parent).addScaledVector(rel, ch.len[i]! / d)
      target.lerpVectors(ch.rest[i]!, rest[i]!, t)
      rel.subVectors(p, target)
      const cap = LOCK_SPRING.maxDev[i] ?? LOCK_SPRING.maxDev[3]
      if (rel.length() > cap) p.copy(target).addScaledVector(rel, cap / rel.length())
      for (const sph of colliders) {
        rel.subVectors(p, sph.c)
        const dc = rel.length()
        if (dc < sph.r) p.copy(sph.c).addScaledVector(dc > 1e-9 ? rel.divideScalar(dc) : WORLD_UP, sph.r)
      }
    }
    for (let i = 1; i < n; i++) ch.vel[i]!.subVectors(ch.pos[i]!, prev[i]!).divideScalar(h)
  }
  for (let i = 0; i < n; i++) ch.rest[i]!.copy(rest[i]!)
}
