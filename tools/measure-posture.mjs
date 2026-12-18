// Side-view posture of the shipped avatar clips: the plumb line (head, shoulders, hips, knees, ankles),
// the lean of the trunk and of each spine segment, the pelvis tilt, and the centre of gravity against
// the feet on the ground. The avatar faces +Z with Y up: forward angles are positive.
//   node tools/measure-posture.mjs [glb] [Clip:t,Clip:t...]
// Without a list: every clip, sampled over its whole length (mean and range).
import { readFileSync } from 'node:fs'
import { AnimationMixer, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { postureOf } from '../src/game/avatar/posture.ts'

const file = process.argv[2] ?? 'public/models/gatta-avatar.glb'
const buf = readFileSync(file)
await MeshoptDecoder.ready
const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  .parseAsync(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '')
const root = gltf.scene
const P = (n) => root.getObjectByName(n).getWorldPosition(new Vector3())

function sample(clipName, t) {
  const clip = gltf.animations.find((c) => c.name === clipName)
  const mixer = new AnimationMixer(root)
  mixer.clipAction(clip).play()
  mixer.update(t)
  root.updateMatrixWorld(true)
  const p = postureOf(P)
  mixer.stopAllAction()
  mixer.uncacheRoot(root)
  return p
}

const fmt = (v) => (typeof v === 'number' ? v.toFixed(1) : v)
const list = process.argv[3]
if (list) {
  for (const item of list.split(',')) {
    const [c, t] = item.split(':')
    console.log(item, JSON.stringify(sample(c, +t), (k, v) => (typeof v === 'number' ? +v.toFixed(3) : v)))
  }
} else {
  for (const clip of gltf.animations) {
    const n = 40
    const rows = Array.from({ length: n }, (_, i) => sample(clip.name, (i / n) * clip.duration))
    const keys = ['trunk', 'pelvis', 'neck', 'head', 'shoulderOverHip', 'ankleOverHip', 'cogMargin', 'cogOverAnkles']
    const out = keys.map((k) => {
      const v = rows.map((r) => r[k]).filter((x) => x !== null)
      if (!v.length) return `${k} -`
      const mean = v.reduce((a, b) => a + b, 0) / v.length
      return `${k} ${fmt(mean)} [${fmt(Math.min(...v))}, ${fmt(Math.max(...v))}]`
    })
    console.log(clip.name.padEnd(15), out.join(' | '))
  }
}
