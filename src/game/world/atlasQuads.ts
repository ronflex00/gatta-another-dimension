import { BufferAttribute, BufferGeometry } from 'three'
import type { Slot } from './signs'

export interface AtlasQuad {
  pos: readonly [number, number, number]
  size: readonly [number, number]
  /** 0 faces +Z (south); π/2 faces +X (east). */
  rotY: number
  /** Lean back from vertical (radians): the top edge goes towards the back, the normal towards +y. */
  tilt?: number
  slot: Slot
  flicker?: number
}

/** Merges vertical quads textured from an atlas into one geometry (one draw call). */
export function atlasQuads(items: readonly AtlasQuad[], atlasSize: number): BufferGeometry {
  const pos = new Float32Array(items.length * 12)
  const nor = new Float32Array(items.length * 12)
  const uv = new Float32Array(items.length * 8)
  const flick = new Float32Array(items.length * 4)
  const index = new Uint16Array(items.length * 6)
  items.forEach((q, i) => {
    const c = Math.cos(q.rotY)
    const s = Math.sin(q.rotY)
    // local right axis (x) rotated about Y, normal = rotated +Z; tilt turns up and normal about right
    const rx = c
    const rz = -s
    const ct = Math.cos(q.tilt ?? 0)
    const st = Math.sin(q.tilt ?? 0)
    const up = [-s * st, ct, -c * st] as const
    const nrm = [s * ct, st, c * ct] as const
    const hw = q.size[0] / 2
    const hh = q.size[1] / 2
    const corners = [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]] as const
    const u0 = q.slot.x / atlasSize
    const u1 = (q.slot.x + q.slot.w) / atlasSize
    const v1 = 1 - q.slot.y / atlasSize
    const v0 = 1 - (q.slot.y + q.slot.h) / atlasSize
    const uvs = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]] as const
    corners.forEach(([x, y], k) => {
      const o = (i * 4 + k) * 3
      pos[o] = q.pos[0] + rx * x + up[0] * y
      pos[o + 1] = q.pos[1] + up[1] * y
      pos[o + 2] = q.pos[2] + rz * x + up[2] * y
      nor[o] = nrm[0]
      nor[o + 1] = nrm[1]
      nor[o + 2] = nrm[2]
      uv[(i * 4 + k) * 2] = uvs[k]![0]
      uv[(i * 4 + k) * 2 + 1] = uvs[k]![1]
      flick[i * 4 + k] = q.flicker ?? 0
    })
    index.set([0, 1, 2, 0, 2, 3].map((v) => v + i * 4), i * 6)
  })
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(pos, 3))
  g.setAttribute('normal', new BufferAttribute(nor, 3))
  g.setAttribute('uv', new BufferAttribute(uv, 2))
  g.setAttribute('aFlicker', new BufferAttribute(flick, 1))
  g.setIndex(new BufferAttribute(index, 1))
  g.computeBoundingSphere()
  return g
}
