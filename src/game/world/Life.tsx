import { useFrame } from '@react-three/fiber'
import { CuboidCollider, RigidBody } from '@react-three/rapier'
import { useEffect, useMemo } from 'react'
import {
  CanvasTexture, Color, DoubleSide, Euler, InstancedMesh, Matrix4, MeshBasicMaterial, PlaneGeometry, Quaternion, SRGBColorSpace, Vector3,
  type BufferGeometry, type Material,
} from 'three'
import { colors } from '../../design/tokens'
import { playerState } from '../player/playerState'
import type { Part } from './buildingKit'
import { buildings } from './district'
import { FLOCK_HOMES, NPC_SIZE, cloudX, createFlock, leafPose, npcs, smokePuff, stepFlock, type Flock } from './life'
import { cityMaterials } from './materials'
import { mergeParts } from './mergeParts'

const part = (tag: string, color: string, pos: Part['pos'], size: Part['size'], shape: Part['shape'] = 'box', rot?: Part['rot']): Part =>
  ({ tag, layer: 'solid', color, shape, pos, size, ...(rot ? { rot } : {}) })

/** Merges parts into one solid-layer geometry (all life models are single-layer). */
const solidGeo = (parts: Part[]) => mergeParts(parts).get('solid')!

// ——— models (local space, facing +z) ———

const PIGEON = () => solidGeo([
  part('body', '#7d7a88', [0, 0.12, 0], [0.16, 0.15, 0.28], 'ball'),
  part('neck', '#5a7a78', [0, 0.19, 0.09], [0.1, 0.1, 0.1], 'ball'),
  part('head', '#6e6b7a', [0, 0.24, 0.13], [0.09, 0.09, 0.09], 'ball'),
  part('beak', '#e8c27a', [0, 0.235, 0.18], [0.025, 0.025, 0.05]),
  part('tail', '#4d4a58', [0, 0.11, -0.16], [0.1, 0.03, 0.1]),
  ...[-0.035, 0.035].map((x) => part('leg', '#d36b5b', [x, 0.03, 0.01], [0.015, 0.06, 0.015])),
])
/** One wing, hinged at x = 0 and spreading along +x. */
const WING = () => solidGeo([part('wing', '#6a6776', [0.09, 0, -0.02], [0.18, 0.015, 0.14])])

const NPC_PALETTES = [
  { top: colors.red, legs: '#2a2733', skin: '#7a4a32', hair: '#1a1418' },
  { top: '#3a6f8f', legs: '#3b3442', skin: '#c08a64', hair: '#2b1d16' },
  { top: colors.yellow, legs: '#25222c', skin: '#5c3826', hair: '#141016' },
  { top: '#6b4f8a', legs: '#2f3a33', skin: '#a8714f', hair: '#3a2418' },
]
const NPC_MODEL = (p: (typeof NPC_PALETTES)[number]) => solidGeo([
  ...[-0.1, 0.1].flatMap((x) => [
    part('shoe', colors.cream, [x, 0.05, 0.03], [0.13, 0.1, 0.26]),
    part('leg', p.legs, [x, 0.47, 0], [0.15, 0.78, 0.17]),
  ]),
  part('hoodie', p.top, [0, 1.13, 0], [0.46, 0.58, 0.26]),
  part('hood', p.top, [0, 1.42, -0.1], [0.3, 0.14, 0.12]),
  ...[-0.29, 0.29].flatMap((x) => [
    part('arm', p.top, [x, 1.13, 0.02], [0.12, 0.54, 0.14], 'box', [0, 0, x > 0 ? 0.08 : -0.08]),
    part('hand', p.skin, [x * 1.08, 0.83, 0.04], [0.09, 0.1, 0.09], 'ball'),
  ]),
  part('neck', p.skin, [0, 1.47, 0], [0.11, 0.08, 0.11], 'cyl'),
  part('head', p.skin, [0, 1.6, 0.01], [0.24, 0.27, 0.25], 'ball'),
  part('hair', p.hair, [0, 1.7, -0.02], [0.26, 0.14, 0.26], 'ball'),
])

/** Cel-shaded cloud billboard: hard-edged lobes, a lit top and a lavender underside (no blur). */
function cloudTexture() {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 192
  const g = c.getContext('2d')!
  const lobes: [number, number, number][] = [[120, 120, 62], [200, 92, 84], [300, 84, 92], [385, 112, 66], [450, 132, 42], [60, 140, 40]]
  const shape = (dy: number) => {
    g.beginPath()
    for (const [x, y, r] of lobes) { g.moveTo(x + r, y + dy); g.arc(x, y + dy, r, 0, Math.PI * 2) }
    g.rect(40, 130 + dy, 430, 30)
  }
  g.fillStyle = '#c48ab0' // shadow side
  shape(0)
  g.fill()
  g.save()
  g.beginPath()
  g.rect(0, 0, 512, 118) // lit upper part only
  g.clip()
  g.fillStyle = '#ffd2bd'
  shape(-10)
  g.fill()
  g.restore()
  const tex = new CanvasTexture(c)
  tex.colorSpace = SRGBColorSpace
  return tex
}
const PUFF = () => solidGeo([part('puff', '#b9a9c6', [0, 0, 0], [1, 1, 1], 'ball')])

/** Chimneys that smoke: roof-top positions on three tall fillers. */
const CHIMNEYS = (['plaza-nw', 'main-w1', 'alley-s'] as const).map((id, i) => {
  const b = buildings.find((x) => x.id === id)!
  const r = b.rect
  const x = r.x0 + (r.x1 - r.x0) * (i === 1 ? 0.3 : 0.7)
  const z = r.z0 + (r.z1 - r.z0) * 0.35
  return { x, z, top: b.height + 1.6 }
})

// low on the dome (24–38° up): that band shows between the rooftops in a third-person view
const CLOUDS = Array.from({ length: 14 }, (_, i) => ({
  x0: -260 + i * 37 + (i % 3) * 11, elev: 0.42 + ((i * 3) % 4) * 0.08, scale: 1 + ((i * 53) % 4) * 0.17,
}))
const LEAVES = 22
const BIRDS_PER_FLOCK = 6

const m4 = new Matrix4()
const q = new Quaternion()
const e = new Euler()
const v = new Vector3()
const s = new Vector3()
const wingLocal = new Matrix4()
const tmp = new Matrix4()

/** Ambient life: pigeons, passers-by, clouds, chimney smoke and falling leaves. */
export function Life() {
  const built = useMemo(() => {
    const flocks: Flock[] = FLOCK_HOMES.map((h, i) => createFlock(h, BIRDS_PER_FLOCK, 100 + i))
    const birdCount = flocks.length * BIRDS_PER_FLOCK
    const toon = cityMaterials.solid
    const sky = new MeshBasicMaterial({ map: cloudTexture(), transparent: true, depthWrite: false, fog: false, toneMapped: false })
    const leafMat = new MeshBasicMaterial({ side: DoubleSide })
    const mk = (geo: BufferGeometry, mat: Material, count: number, name: string, shadow = false) => {
      const mesh = new InstancedMesh(geo, mat, count)
      mesh.name = name
      mesh.castShadow = shadow
      mesh.frustumCulled = false // instances move every frame; bounds would go stale
      return mesh
    }
    const birds = mk(PIGEON(), toon, birdCount, 'life-pigeons', true)
    const wings = mk(WING(), toon, birdCount * 2, 'life-pigeon-wings')
    const clouds = mk(new PlaneGeometry(40, 15), sky, CLOUDS.length, 'life-clouds')
    const puffs = mk(PUFF(), toon, CHIMNEYS.length * 6, 'life-smoke')
    const leaves = mk(new PlaneGeometry(0.14, 0.09), leafMat, LEAVES, 'life-leaves')
    const leafTones = ['#d9822b', '#c4562f', '#a6a33a', '#e0a640'].map((c) => new Color(c))
    for (let i = 0; i < LEAVES; i++) leaves.setColorAt(i, leafTones[i % leafTones.length]!)
    leaves.instanceColor!.needsUpdate = true

    const people = NPC_PALETTES.map((p, k) => {
      const list = npcs.filter((n) => n.palette === k)
      return list.length ? { list, mesh: mk(NPC_MODEL(p), toon, list.length, `life-npc-${k}`, true) } : null
    }).filter((x) => x !== null)

    const chimneyGeo = solidGeo(CHIMNEYS.flatMap((c) => [
      part('chimney', '#5a4a52', [c.x, c.top - 0.9, c.z], [0.7, 1.8, 0.7]),
      part('chimney-cap', '#2c2530', [c.x, c.top + 0.05, c.z], [0.85, 0.1, 0.85]),
    ]))
    return { flocks, birds, wings, clouds, puffs, leaves, people, chimneyGeo, sky, leafMat }
  }, [])

  useEffect(() => () => {
    const { birds, wings, clouds, puffs, leaves, people, chimneyGeo, sky, leafMat } = built
    for (const m of [birds, wings, clouds, puffs, leaves, ...people.map((p) => p.mesh)]) m.geometry.dispose()
    chimneyGeo.dispose()
    sky.map?.dispose()
    sky.dispose()
    leafMat.dispose()
  }, [built])

  useFrame(({ camera, clock }, delta) => {
    const t = clock.elapsedTime
    const dt = Math.min(delta, 0.05)
    const { flocks, birds, wings, clouds, puffs, leaves, people } = built

    // pigeons: step the pure flock logic, then pose bodies and wings
    let i = 0
    for (const f of flocks) {
      stepFlock(f, playerState.position, dt)
      for (const b of f.birds) {
        const flying = b.state !== 'ground'
        const peck = flying ? 0 : Math.max(0, Math.sin(b.t * 2.3 + i)) ** 8 * 0.7
        q.setFromEuler(e.set(flying ? -0.15 : peck, b.yaw, 0, 'YXZ'))
        m4.compose(v.set(b.x, b.y, b.z), q, s.set(1, 1, 1))
        birds.setMatrixAt(i, m4)
        const flap = flying ? Math.sin(b.t * 22 + i) * 0.9 : -1.35
        for (const side of [0, 1]) {
          wingLocal.makeRotationY(side ? Math.PI : 0)
          wingLocal.multiply(tmp.makeTranslation(0.06, 0.15, 0))
          wingLocal.multiply(tmp.makeRotationZ(flap))
          wings.setMatrixAt(i * 2 + side, tmp.multiplyMatrices(m4, wingLocal))
        }
        i++
      }
    }
    birds.instanceMatrix.needsUpdate = true
    wings.instanceMatrix.needsUpdate = true

    // clouds ride a dome around the camera (inside the far plane), drifting in azimuth
    CLOUDS.forEach((c, k) => {
      const az = (cloudX(t, c.x0) / 260) * Math.PI
      const r = 140
      const y = Math.sin(c.elev) * r
      const flat = Math.cos(c.elev) * r
      q.setFromAxisAngle(v.set(0, 1, 0), Math.atan2(-Math.cos(az), -Math.sin(az))) // face the camera
      m4.compose(v.set(camera.position.x + Math.cos(az) * flat, y, camera.position.z + Math.sin(az) * flat), q, s.setScalar(c.scale))
      clouds.setMatrixAt(k, m4)
    })
    clouds.instanceMatrix.needsUpdate = true

    // chimney smoke
    CHIMNEYS.forEach((c, k) => {
      for (let p = 0; p < 6; p++) {
        const puff = smokePuff(t, p, 6)
        const size = 0.3 + puff.scale * 1.1
        m4.compose(v.set(c.x + puff.drift, c.top + 0.3 + puff.rise, c.z + puff.drift * 0.3), q.identity(), s.set(size, size * 0.85, size))
        if (puff.scale < 0.02) m4.makeScale(0, 0, 0)
        puffs.setMatrixAt(k * 6 + p, m4)
      }
    })
    puffs.instanceMatrix.needsUpdate = true

    // leaves
    for (let k = 0; k < LEAVES; k++) {
      const l = leafPose(t, k)
      q.setFromEuler(e.set(l.spin, l.spin * 0.7, l.spin * 0.3, 'XYZ'))
      m4.compose(v.set(l.x, l.y, l.z), q, s.setScalar(l.scale))
      leaves.setMatrixAt(k, m4)
    }
    leaves.instanceMatrix.needsUpdate = true

    // passers-by: breathing and a slow weight shift
    for (const p of people) {
      p.list.forEach((n, k) => {
        q.setFromEuler(e.set(0, n.rotY + Math.sin(t * 0.35 + n.phase) * 0.06, Math.sin(t * 0.5 + n.phase) * 0.015, 'YXZ'))
        m4.compose(v.set(n.x, n.y, n.z), q, s.set(1, 1 + Math.sin(t * 1.7 + n.phase) * 0.012, 1))
        p.mesh.setMatrixAt(k, m4)
      })
      p.mesh.instanceMatrix.needsUpdate = true
    }
  })

  return (
    <group name="Life">
      <primitive object={built.birds} />
      <primitive object={built.wings} />
      <primitive object={built.clouds} />
      <primitive object={built.puffs} />
      <primitive object={built.leaves} />
      {built.people.map((p) => <primitive key={p.mesh.name} object={p.mesh} />)}
      <mesh name="life-chimneys" geometry={built.chimneyGeo} material={cityMaterials.solid} castShadow receiveShadow />
      <RigidBody type="fixed" colliders={false}>
        {npcs.map((n, k) => (
          <CuboidCollider key={k} args={[NPC_SIZE / 2, 0.88, NPC_SIZE / 2]} position={[n.x, n.y + 0.88, n.z]} />
        ))}
      </RigidBody>
    </group>
  )
}
