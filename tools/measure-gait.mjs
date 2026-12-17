// Measures each locomotion clip's natural ground speed: the speed at which the sole points that carry
// the body (heel, then the push-off pivot of the sneaker) stay still on the ground while the in-place
// loop plays and the root moves forward. Compares it with the speed the build declared in
// avatarClips.json (the one the runtime uses to set the playback rate).
//   node tools/measure-gait.mjs [public/models/gatta-avatar.glb]
// An older measure followed the lower ankle; the ankle travels while the foot rolls from heel to
// toe, so it under-read the walk (1.96 m/s for a 2.18 m/s clip).
import { readFileSync } from 'node:fs'
import { AnimationMixer, SkinnedMesh, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'

const file = process.argv[2] ?? 'public/models/gatta-avatar.glb'
const buf = readFileSync(file)
await MeshoptDecoder.ready
const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  .parseAsync(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '')
const root = gltf.scene
const clipsJson = JSON.parse(readFileSync('src/game/avatar/avatarClips.json', 'utf8'))
const feet = ['Foot_L', 'Foot_R'].map((n) => root.getObjectByName(n))

// sole probes from the rest pose (same rule as src/game/avatar/soleProbes.ts); fixed ones otherwise
root.updateMatrixWorld(true)
let sole = null
root.traverse((o) => { if (!sole && o instanceof SkinnedMesh && o.material?.name === 'toon_shoe_sole') sole = o })
let probes
if (sole) {
  sole.skeleton.update()
  const pos = sole.geometry.getAttribute('position')
  const flat = [[], []]
  for (let k = 0; k < pos.count; k++) {
    const p = sole.localToWorld(sole.getVertexPosition(k, new Vector3()))
    if (p.y < 0.003) flat[p.x > 0 ? 0 : 1].push(p)
  }
  probes = flat.map((pts, i) => [pts.reduce((m, v) => (v.z < m.z ? v : m)), pts.reduce((m, v) => (v.z > m.z ? v : m))]
    .map((w) => feet[i].worldToLocal(w.clone())))
} else {
  probes = feet.map((f) => {
    const a = f.getWorldPosition(new Vector3())
    return [a.clone().add(new Vector3(0, -0.092, -0.05)), a.clone().add(new Vector3(0, -0.088, 0.11))].map((w) => f.worldToLocal(w))
  })
}
const ground = Math.min(...probes.flatMap((ps, i) => ps.map((q) => feet[i].localToWorld(q.clone()).y)))

function tracks(clip) {
  const mixer = new AnimationMixer(root)
  mixer.clipAction(clip).play()
  const n = 400
  const dt = (2 * clip.duration) / n
  const out = [[], [], [], []]
  mixer.update(0)
  for (let i = 0; i <= n; i++) {
    root.updateMatrixWorld(true)
    feet.forEach((f, k) => probes[k].forEach((q, j) => out[k * 2 + j].push({ p: f.localToWorld(q.clone()), t: i * dt })))
    mixer.update(dt)
  }
  mixer.stopAllAction()
  mixer.uncacheRoot(root)
  return out
}

/** worst drift (m) of a sole point over a contact (within 1 cm of the ground) at root speed v */
function worstSlip(tr, v) {
  let worst = 0
  for (const track of tr) {
    let start = null
    for (const s of track) {
      const x = s.p.x, z = s.p.z + v * s.t
      if (s.p.y < ground + 0.01) {
        start ??= { x, z }
        worst = Math.max(worst, Math.hypot(x - start.x, z - start.z))
      } else start = null
    }
  }
  return worst
}

for (const clip of gltf.animations) {
  const declared = clipsJson.locomotion?.[clip.name]?.speed
  if (declared === undefined) {
    const tr = tracks(clip)
    console.log(clip.name, 'duration', clip.duration.toFixed(3), 'in place: worst sole drift', worstSlip(tr, 0).toFixed(3), 'm')
    continue
  }
  const tr = tracks(clip)
  let best = { v: 0, slip: Infinity }
  for (let v = declared * 0.7; v <= declared * 1.3; v += declared * 0.005) {
    const slip = worstSlip(tr, v)
    if (slip < best.slip) best = { v, slip }
  }
  console.log(clip.name, 'duration', clip.duration.toFixed(3), 'declared', declared.toFixed(3), 'm/s',
    '| sole-still speed', best.v.toFixed(3), 'm/s (worst drift', best.slip.toFixed(3), 'm)',
    '| drift at declared', worstSlip(tr, declared).toFixed(3), 'm')
}
