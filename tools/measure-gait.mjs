// Measures each locomotion clip's natural ground speed: horizontal speed of the lowest foot
// (the planted one) relative to the hips. node tools/measure-gait.mjs public/models/gatta-avatar.glb
import { readFileSync } from 'node:fs'
import { AnimationMixer, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'

const buf = readFileSync(process.argv[2] ?? 'public/models/gatta-avatar.glb')
const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)
await MeshoptDecoder.ready
const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(ab, '')
const root = gltf.scene
const feet = ['Foot_L', 'Foot_R'].map((n) => root.getObjectByName(n))
for (const clip of gltf.animations) {
  const mixer = new AnimationMixer(root)
  mixer.stopAllAction()
  mixer.clipAction(clip).play()
  const N = 240
  const dt = clip.duration / N
  const samples = []
  mixer.update(0)
  for (let i = 0; i <= N; i++) {
    root.updateMatrixWorld(true)
    samples.push(feet.map((f) => f.getWorldPosition(new Vector3())))
    mixer.update(dt)
  }
  // per sample, the lower foot is the planted one; it slides backward at the ground speed
  let dist = 0, time = 0, minY = Infinity
  for (const s of samples) for (const p of s) minY = Math.min(minY, p.y)
  for (let i = 1; i < samples.length; i++) {
    const k = samples[i][0].y <= samples[i][1].y ? 0 : 1
    const dz = samples[i][k].z - samples[i - 1][k].z
    if (samples[i][k].y < minY + 0.03 && dz < 0) { dist -= dz; time += dt }
  }
  console.log(clip.name, 'duration', clip.duration.toFixed(3), 'planted speed m/s', time ? (dist / time).toFixed(2) : '-', 'footMinY', minY.toFixed(3))
  mixer.uncacheRoot(root)
}
