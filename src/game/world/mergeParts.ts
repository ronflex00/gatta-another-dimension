import { BoxGeometry, BufferAttribute, BufferGeometry, Color, CylinderGeometry, Euler, IcosahedronGeometry, Matrix3, Matrix4, Quaternion, Vector3 } from 'three'
import type { Layer, Part } from './buildingKit'

/** Flat-shaded low-poly sphere (foliage, bushes); indexed so it merges like the others. */
function ball() {
  const g = new IcosahedronGeometry(0.5, 1)
  g.setIndex([...Array(g.getAttribute('position').count).keys()])
  return g
}

const BASE = {
  box: new BoxGeometry(1, 1, 1),
  cyl: new CylinderGeometry(0.5, 0.5, 1, 24),
  ball: ball(),
}

/** Bakes parts into one indexed geometry per layer, colour per vertex (one draw call per layer). */
export function mergeParts(parts: readonly Part[]): Map<Layer, BufferGeometry> {
  const byLayer = new Map<Layer, Part[]>()
  for (const p of parts) {
    const list = byLayer.get(p.layer)
    if (list) list.push(p)
    else byLayer.set(p.layer, [p])
  }
  const out = new Map<Layer, BufferGeometry>()
  const m = new Matrix4()
  const nm = new Matrix3()
  const q = new Quaternion()
  const e = new Euler()
  const v = new Vector3()
  const c = new Color()
  for (const [layer, list] of byLayer) {
    let verts = 0
    let idx = 0
    for (const p of list) {
      const base = BASE[p.shape ?? 'box']
      verts += base.getAttribute('position').count
      idx += base.getIndex()!.count
    }
    const pos = new Float32Array(verts * 3)
    const nor = new Float32Array(verts * 3)
    const col = new Float32Array(verts * 3)
    const index = verts > 65535 ? new Uint32Array(idx) : new Uint16Array(idx)
    let vo = 0
    let io = 0
    for (const p of list) {
      const base = BASE[p.shape ?? 'box']
      const bp = base.getAttribute('position')
      const bn = base.getAttribute('normal')
      const bi = base.getIndex()!
      q.setFromEuler(e.set(...(p.rot ?? [0, 0, 0])))
      m.compose(v.set(...p.pos), q, new Vector3(...p.size))
      nm.getNormalMatrix(m)
      c.set(p.color)
      for (let i = 0; i < bp.count; i++) {
        v.fromBufferAttribute(bp, i).applyMatrix4(m)
        pos.set([v.x, v.y, v.z], (vo + i) * 3)
        v.fromBufferAttribute(bn, i).applyMatrix3(nm).normalize()
        nor.set([v.x, v.y, v.z], (vo + i) * 3)
        col.set([c.r, c.g, c.b], (vo + i) * 3)
      }
      for (let i = 0; i < bi.count; i++) index[io + i] = bi.getX(i) + vo
      vo += bp.count
      io += bi.count
    }
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(pos, 3))
    g.setAttribute('normal', new BufferAttribute(nor, 3))
    g.setAttribute('color', new BufferAttribute(col, 3))
    g.setIndex(new BufferAttribute(index, 1))
    g.computeBoundingSphere()
    out.set(layer, g)
  }
  return out
}
