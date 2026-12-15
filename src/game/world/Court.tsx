import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import {
  BackSide, BufferAttribute, BufferGeometry, CanvasTexture, Group, LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial,
  MeshToonMaterial, Object3D, SRGBColorSpace, SphereGeometry, SpotLight, TorusGeometry,
} from 'three'
import { colors } from '../../design/tokens'
import { useSettings } from '../../store/useSettings'
import { shotRuntime } from '../minigame/runtime'
import { QUALITY, activeFloodlights } from '../render/quality'
import { toonRamp } from '../render/toon'
import { BALL, FLOODLIGHTS, HOOP, NET_SWAY_GLSL, ballSeamDistance, netKick } from './court'
import { createRng } from './rng'

// ——— ball: pebbled orange with black seams, baked into an equirectangular canvas ———

const SEAM_W = 0.028

function ballTexture() {
  const W = 512
  const H = 256
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const g = c.getContext('2d')!
  const img = g.createImageData(W, H)
  const rng = createRng(24)
  for (let j = 0; j < H; j++) {
    const theta = ((j + 0.5) / H) * Math.PI
    for (let i = 0; i < W; i++) {
      // same mapping as three's SphereGeometry uvs
      const phi = ((i + 0.5) / W) * Math.PI * 2
      const p: [number, number, number] = [-Math.cos(phi) * Math.sin(theta), Math.cos(theta), Math.sin(phi) * Math.sin(theta)]
      const seam = ballSeamDistance(p) < SEAM_W
      const pebble = rng.next() < 0.22 ? 0.86 : 1 // grain: scattered darker pebbles
      const o = (j * W + i) * 4
      if (seam) img.data.set([22, 16, 20, 255], o)
      else img.data.set([232 * pebble, 104 * pebble, 38 * pebble, 255], o)
    }
  }
  g.putImageData(img, 0, 0)
  const tex = new CanvasTexture(c)
  tex.colorSpace = SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

// ——— net: diamond mesh of line segments swaying in the vertex shader ———

const NET_STRANDS = 12
const NET_ROWS = 5
const NET_DEPTH = 0.42

function netGeometry() {
  const pos: number[] = []
  const depth: number[] = []
  const point = (row: number, k: number) => {
    const d = row / NET_ROWS
    const a = ((k + (row % 2) * 0.5) / NET_STRANDS) * Math.PI * 2
    const r = HOOP.rimR * (1 - 0.38 * d)
    return { p: [HOOP.x + Math.cos(a) * r, HOOP.rimY - NET_DEPTH * d, HOOP.z + Math.sin(a) * r], d }
  }
  const seg = (a: ReturnType<typeof point>, b: ReturnType<typeof point>) => {
    pos.push(...a.p, ...b.p)
    depth.push(a.d, b.d)
  }
  for (let row = 0; row < NET_ROWS; row++) for (let k = 0; k < NET_STRANDS; k++) {
    const a = point(row, k)
    // each knot ties to the two knots below it: diamonds
    seg(a, point(row + 1, row % 2 ? k + 1 : k))
    seg(a, point(row + 1, row % 2 ? k : k - 1))
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  g.setAttribute('aDepth', new BufferAttribute(new Float32Array(depth), 1))
  g.computeBoundingSphere()
  return g
}

function netMaterial(time: { value: number }, kick: { value: number }) {
  const m = new LineBasicMaterial({ color: '#f4efe6' })
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = time
    shader.uniforms.uKick = kick
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nattribute float aDepth;\nuniform float uTime;\nuniform float uKick;\n${NET_SWAY_GLSL}`)
      .replace('#include <begin_vertex>', `vec3 transformed = vec3(position);
transformed.x += netSway(aDepth, uTime, 0.035);
transformed.z += netSway(aDepth, uTime + 1.3, 0.025);
// basket: the net stretches down and whips, then settles (uKick from netKick)
float whip = uKick * aDepth;
transformed.y -= whip * 0.16;
transformed.x += whip * 0.05 * sin(uTime * 24.0 + aDepth * 5.0 + position.z * 9.0);
transformed.z += whip * 0.05 * cos(uTime * 21.0 + aDepth * 4.0 + position.x * 9.0);
transformed.xz = mix(transformed.xz, vec2(${HOOP.x.toFixed(3)}, ${HOOP.z.toFixed(3)}), whip * 0.18);`)
  }
  m.customProgramCacheKey = () => 'net-sway'
  return m
}

/** Rim, net, ball and the four floodlights (real spot lights, no shadows). */
export function Court() {
  const time = useMemo(() => ({ value: 0 }), [])
  const kick = useMemo(() => ({ value: 0 }), [])
  const quality = useSettings((st) => st.quality())
  const built = useMemo(() => {
    const rim = new Mesh(new TorusGeometry(HOOP.rimR, 0.011, 8, 40).rotateX(Math.PI / 2), new MeshToonMaterial({ color: '#ff6a2a', gradientMap: toonRamp }))
    rim.position.set(HOOP.x, HOOP.rimY, HOOP.z)
    rim.name = 'court-rim'
    const net = new LineSegments(netGeometry(), netMaterial(time, kick))
    net.name = 'court-net'
    const ball = new Group()
    ball.name = 'court-ball'
    ball.position.set(...BALL.rest)
    const sphere = new SphereGeometry(BALL.r, 32, 16)
    const body = new Mesh(sphere, new MeshToonMaterial({ map: ballTexture(), gradientMap: toonRamp }))
    body.castShadow = true
    body.rotation.set(0.4, 0.7, 0.2)
    const outline = new Mesh(sphere, new MeshBasicMaterial({ color: colors.ink, side: BackSide }))
    outline.scale.setScalar(1.07)
    ball.add(body, outline)
    const lights = FLOODLIGHTS.map((f, i) => {
      const l = new SpotLight('#fff1d6', f.intensity, 34, 0.62, 0.55, 2)
      l.name = `court-flood-${i}`
      l.position.set(...f.pos)
      const target = new Object3D()
      target.position.set(...f.target)
      l.target = target
      return { l, target }
    })
    return { rim, net, ball, body, outline, lights }
  }, [time, kick])

  useEffect(() => () => {
    built.rim.geometry.dispose()
    ;(built.rim.material as MeshToonMaterial).dispose()
    built.net.geometry.dispose()
    ;(built.net.material as LineBasicMaterial).dispose()
    built.body.geometry.dispose()
    ;(built.body.material as MeshToonMaterial).map?.dispose()
    ;(built.body.material as MeshToonMaterial).dispose()
    ;(built.outline.material as MeshBasicMaterial).dispose()
    for (const { l } of built.lights) l.dispose()
  }, [built])

  // Low quality keeps two floodlights (opposite corners), a little brighter.
  useEffect(() => {
    const keep = activeFloodlights(quality)
    built.lights.forEach(({ l }, i) => {
      l.visible = keep.includes(i)
      l.intensity = FLOODLIGHTS[i]!.intensity * QUALITY[quality].floodBoost
    })
  }, [built, quality])

  useFrame(({ clock }, dt) => {
    time.value = clock.elapsedTime
    kick.value = netKick(clock.elapsedTime - shotRuntime.netKickAt)
    // the ball: on its rack, or wherever the mini-game puts it, spinning as it rolls or flies
    if (shotRuntime.ballMode === 'rack') built.ball.position.set(...BALL.rest)
    else built.ball.position.copy(shotRuntime.ballPos)
    if (shotRuntime.spinRate > 0 && shotRuntime.ballMode === 'free') {
      built.body.rotateOnWorldAxis(shotRuntime.spinAxis, shotRuntime.spinRate * Math.min(dt, 0.1))
    }
  })

  return (
    <group name="Court">
      <primitive object={built.rim} />
      <primitive object={built.net} />
      <primitive object={built.ball} />
      {built.lights.map(({ l, target }) => (
        <group key={l.name}>
          <primitive object={l} />
          <primitive object={target} />
        </group>
      ))}
    </group>
  )
}
