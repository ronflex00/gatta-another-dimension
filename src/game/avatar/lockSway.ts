import { Vector3, type Material } from 'three'
import type { Vec2 } from '../player/movement'
import { LOCK_ATTRIBUTES } from './toonify'

export const LOCK_SWAY = {
  /** Lag of the lock tips per m/s of local velocity, metres. */
  lagPerSpeed: 0.012,
  maxLag: 0.05,
  /** Rate at which the tips catch up with their target (lower = floppier). */
  follow: 7,
  /** Idle breathing sway amplitude at the tips, metres. */
  idle: 0.006,
} as const

export interface LockUniforms {
  uLockTime: { value: number }
  /** Tip offset in the mesh's bind space (already divided by the bind scale). */
  uLockLag: { value: Vector3 }
}

export const createLockUniforms = (): LockUniforms => ({
  uLockTime: { value: 0 },
  uLockLag: { value: new Vector3() },
})

/** Where the tips want to be: behind the motion, bounded. Velocity is in avatar space (+Z forward). */
export function swayTarget(localVelocity: Vec2): Vec2 {
  const x = -localVelocity.x * LOCK_SWAY.lagPerSpeed
  const z = -localVelocity.z * LOCK_SWAY.lagPerSpeed
  const len = Math.hypot(x, z)
  if (len <= LOCK_SWAY.maxLag) return { x: x || 0, z: z || 0 }
  const k = LOCK_SWAY.maxLag / len
  return { x: x * k, z: z * k }
}

const DECL = /* glsl */ `${LOCK_ATTRIBUTES}
uniform float uLockTime;
uniform vec3 uLockLag;`

const DISPLACE = /* glsl */ `
{
  float w = pow(_lockt, 1.6) * (0.75 + 0.5 * fract(_lockphase * 0.159));
  vec3 idle = vec3(sin(uLockTime * 1.7 + _lockphase), 0.0, cos(uLockTime * 1.3 + _lockphase * 1.7)) * ${LOCK_SWAY.idle.toFixed(4)};
  transformed += (uLockLag + idle) * w;
}`

/**
 * Adds the lock sway to a material (the toon locks or their outline shell). Runs before any earlier
 * onBeforeCompile hook's output is consumed, so the outline push still applies on top.
 * Patching an already patched material is a no-op that returns its uniforms.
 */
export function patchLockSway(material: Material, uniforms: LockUniforms): LockUniforms {
  const existing = material.userData.lockSway as LockUniforms | undefined
  if (existing) return existing
  material.userData.lockSway = uniforms
  const previous = material.onBeforeCompile.bind(material)
  material.onBeforeCompile = (shader, renderer) => {
    previous(shader, renderer)
    shader.uniforms.uLockTime = uniforms.uLockTime
    shader.uniforms.uLockLag = uniforms.uLockLag
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>${DECL}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>${DISPLACE}`)
  }
  const key = material.customProgramCacheKey.bind(material)
  material.customProgramCacheKey = () => `${key()}|locksway`
  material.needsUpdate = true
  return uniforms
}
