// Balance of the avatar's upper and lower body, from a GLB: relative luminance of the garment materials
// and widths (bind pose): across the varsity's shoulders, across the cargo at the thighs, and the depths.
//   node tools/measure-body.mjs [glb]
import { readFileSync } from 'node:fs'
import { Box3, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'

const buf = readFileSync(process.argv[2] ?? 'public/models/gatta-avatar.glb')
await MeshoptDecoder.ready
const g = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '')
g.scene.updateMatrixWorld(true)
const lum = (c) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b // linear
const mats = {}
const boxes = {}
g.scene.traverse((o) => {
  if (!o.isMesh || Array.isArray(o.material)) return
  const n = o.material.name
  mats[n] ??= +lum(o.material.color).toFixed(4)
  const b = new Box3()
  const p = o.geometry.attributes.position, v = new Vector3()
  for (let i = 0; i < p.count; i++) { o.getVertexPosition(i, v); b.expandByPoint(v.applyMatrix4(o.matrixWorld)) }
  boxes[n] = boxes[n] ? boxes[n].union(b) : b
})
// widths in slices of the garment meshes
const slice = (names, y0, y1) => {
  const b = new Box3()
  g.scene.traverse((o) => {
    if (!o.isMesh || Array.isArray(o.material) || !names.includes(o.material.name)) return
    const p = o.geometry.attributes.position, v = new Vector3()
    for (let i = 0; i < p.count; i++) { o.getVertexPosition(i, v).applyMatrix4(o.matrixWorld); if (v.y >= y0 && v.y <= y1) b.expandByPoint(v) }
  })
  const s = b.getSize(new Vector3())
  return { width: +s.x.toFixed(3), depth: +s.z.toFixed(3) }
}
const hip = g.scene.getObjectByName('UpperLeg_L').getWorldPosition(new Vector3()).y
const knee = g.scene.getObjectByName('LowerLeg_L').getWorldPosition(new Vector3()).y
const sh = g.scene.getObjectByName('UpperArm_L').getWorldPosition(new Vector3()).y
const top = ['toon_varsity_wool', 'toon_top_sleeve']
const bottom = ['toon_bottom_cargo']
const out = {
  luminance: Object.fromEntries(Object.entries(mats).filter(([n]) => /varsity|sleeve|cargo|fold|lip|skin$/.test(n))),
  shoulders: slice(top, sh - 0.06, sh + 0.02),
  chest: slice(['toon_varsity_wool'], sh - 0.2, sh - 0.12),
  thighs: slice(bottom, hip - 0.12, hip - 0.04),
  knees: slice(bottom, knee - 0.03, knee + 0.03),
}
out.ratio = { shouldersOverThighs: +(out.shoulders.width / out.thighs.width).toFixed(3), sleeveOverCargo: +(out.luminance.toon_top_sleeve / out.luminance.toon_bottom_cargo).toFixed(2) }
console.log(JSON.stringify(out, null, 1))
