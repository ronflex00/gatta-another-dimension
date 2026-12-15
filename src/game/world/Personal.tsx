import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import {
  BufferAttribute, BufferGeometry, CanvasTexture, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshToonMaterial, PlaneGeometry,
  RepeatWrapping, SRGBColorSpace, ShaderMaterial, Vector3, type Material,
} from 'three'
import { projects } from '../../data/portfolio'
import { colors } from '../../design/tokens'
import { playerState } from '../player/playerState'
import { toonRamp } from '../render/toon'
import type { Part } from './buildingKit'
import { cityMaterials } from './materials'
import { mergeParts } from './mergeParts'
import { CAT, FLAGS, TICKER, catStart, stepCat, tickerText, type FlagCloth } from './personal'
import { FLAG_WAVE_GLSL, drawFlag, senegalFlag } from './senegal'

// ——— flags: one merged cloth geometry, waving in the vertex shader ———

const FLAG_SEGMENTS = [14, 6] as const

function flagGeometry(flags: readonly FlagCloth[]) {
  const [sx, sy] = FLAG_SEGMENTS
  const perFlag = (sx + 1) * (sy + 1)
  const pos = new Float32Array(flags.length * perFlag * 3)
  const uv = new Float32Array(flags.length * perFlag * 2)
  const u = new Float32Array(flags.length * perFlag)
  const wave = new Float32Array(flags.length * perFlag * 3)
  const fly = new Float32Array(flags.length * perFlag * 3)
  const len = new Float32Array(flags.length * perFlag)
  const index: number[] = []
  flags.forEach((f, k) => {
    const dir = [Math.cos(f.rotY), 0, -Math.sin(f.rotY)] as const
    const nrm = [Math.sin(f.rotY), 0, Math.cos(f.rotY)] as const
    for (let j = 0; j <= sy; j++) for (let i = 0; i <= sx; i++) {
      const n = k * perFlag + j * (sx + 1) + i
      const a = i / sx
      const b = j / sy
      // a slight sag towards the fly end
      const y = f.hoist[1] - b * f.size[1] - a * a * 0.06 * f.size[1]
      pos.set([f.hoist[0] + dir[0] * a * f.size[0], y, f.hoist[2] + dir[2] * a * f.size[0]], n * 3)
      uv.set([a, 1 - b], n * 2)
      u[n] = a
      wave.set(nrm, n * 3)
      fly.set(dir, n * 3)
      len[n] = f.size[0]
      if (i < sx && j < sy) {
        const c = n + sx + 1
        index.push(n, c, n + 1, n + 1, c, c + 1)
      }
    }
  })
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(pos, 3))
  g.setAttribute('normal', new BufferAttribute(wave.slice(), 3))
  g.setAttribute('uv', new BufferAttribute(uv, 2))
  g.setAttribute('aU', new BufferAttribute(u, 1))
  g.setAttribute('aWave', new BufferAttribute(wave, 3))
  g.setAttribute('aFly', new BufferAttribute(fly, 3))
  g.setAttribute('aLen', new BufferAttribute(len, 1))
  g.setIndex(index)
  g.computeBoundingSphere()
  g.boundingSphere!.radius += 0.3 // room for the wave
  return g
}

function flagTexture() {
  const c = document.createElement('canvas')
  c.width = 300
  c.height = 200
  drawFlag(c.getContext('2d')!, senegalFlag(), 0, 0, 300, 200)
  const tex = new CanvasTexture(c)
  tex.colorSpace = SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

function flagMaterial(time: { value: number }) {
  const m = new MeshToonMaterial({ map: flagTexture(), gradientMap: toonRamp, side: DoubleSide })
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = time
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
attribute float aU;
attribute vec3 aWave;
attribute vec3 aFly;
attribute float aLen;
uniform float uTime;
${FLAG_WAVE_GLSL}`)
      .replace('#include <beginnormal_vertex>', `float fw0 = flagWave(aU, uTime);
float fwSlope = (flagWave(aU + 0.01, uTime) - fw0) / (0.01 * aLen);
vec3 objectNormal = normalize(aWave - aFly * fwSlope);`)
      .replace('#include <begin_vertex>', `vec3 transformed = vec3(position) + aWave * fw0;`)
  }
  m.customProgramCacheKey = () => 'flag-wave'
  return m
}

// ——— LED ticker: scrolling text sampled per LED cell ———

const LED_ROWS = 14

function tickerStrip() {
  const text = tickerText(projects.map((p) => p.title))
  const c = document.createElement('canvas')
  const ctx = c.getContext('2d')!
  const font = '700 50px "Barlow Condensed"'
  ctx.font = font
  c.width = Math.ceil(ctx.measureText(text).width)
  c.height = 64
  ctx.font = font
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, c.width, c.height)
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#ffb347'
  ctx.fillText(text, 0, 34)
  const tex = new CanvasTexture(c)
  tex.colorSpace = SRGBColorSpace
  tex.wrapS = RepeatWrapping
  return tex
}

function tickerMaterial(time: { value: number }) {
  const map = tickerStrip()
  const img = map.image as HTMLCanvasElement
  const cols = Math.round(LED_ROWS * (TICKER.size[0] / TICKER.size[1]))
  // visible part of the strip: the panel's aspect at the strip's height
  const window = (img.height * (TICKER.size[0] / TICKER.size[1])) / img.width
  return new ShaderMaterial({
    uniforms: { map: { value: map }, uTime: time, uWindow: { value: window }, uSpeed: { value: 90 / img.width } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D map;
      uniform float uTime;
      uniform float uWindow;
      uniform float uSpeed;
      varying vec2 vUv;
      const vec2 GRID = vec2(${cols.toFixed(1)}, ${LED_ROWS.toFixed(1)});
      void main() {
        vec2 cell = (floor(vUv * GRID) + 0.5) / GRID;
        vec3 c = texture2D(map, vec2(fract(cell.x * uWindow + uTime * uSpeed), cell.y)).rgb;
        float d = length(fract(vUv * GRID) - 0.5);
        float led = 1.0 - smoothstep(0.3, 0.45, d);
        vec3 off = vec3(0.10, 0.05, 0.03);
        gl_FragColor = vec4(mix(vec3(0.015), max(c * 1.4, off), led), 1.0);
        #include <colorspace_fragment>
      }`,
  })
}

function tickerGeometry() {
  const [x, y, z] = TICKER.pos
  const [w, h] = TICKER.size
  const front = new PlaneGeometry(w, h).translate(0, 0, TICKER.offset)
  const back = new PlaneGeometry(w, h).rotateY(Math.PI).translate(0, 0, -TICKER.offset)
  const g = new BufferGeometry()
  const pos = [...front.getAttribute('position').array, ...back.getAttribute('position').array]
  const uv = [...front.getAttribute('uv').array, ...back.getAttribute('uv').array]
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2))
  g.setIndex([...front.getIndex()!.array, ...[...back.getIndex()!.array].map((i) => i + 4)])
  g.translate(x, y, z)
  front.dispose()
  back.dispose()
  return g
}

// ——— the alley cat (easter egg) ———

const cp = (tag: string, color: string, pos: Part['pos'], size: Part['size'], extra: Partial<Part> = {}): Part =>
  ({ tag, layer: 'solid', color, pos, size, ...extra })
const GINGER = '#d9822b'
const STRIPE = '#a85a1c'

const catBody = () => mergeParts([
  cp('body', GINGER, [0, 0.1, 0], [0.34, 0.2, 0.42], { shape: 'ball' }),
  ...[-0.08, 0, 0.08].map((z) => cp('stripe', STRIPE, [0, 0.195, z], [0.22, 0.02, 0.04])),
  ...[-0.07, 0.07].map((x) => cp('paw', colors.cream, [x, 0.03, 0.2], [0.07, 0.05, 0.09], { shape: 'ball' })),
]).get('solid')!
const catTail = () => mergeParts([
  cp('tail', GINGER, [0.06, 0, -0.08], [0.05, 0.05, 0.18], { rot: [0, 0.6, 0] }),
  cp('tail', STRIPE, [0.16, 0, -0.01], [0.05, 0.05, 0.14], { rot: [0, 1.4, 0] }),
]).get('solid')!
const catHead = () => mergeParts([
  cp('head', GINGER, [0, 0.03, 0.06], [0.2, 0.17, 0.18], { shape: 'ball' }),
  cp('muzzle', colors.cream, [0, 0.0, 0.14], [0.09, 0.06, 0.06], { shape: 'ball' }),
  cp('nose', '#d36b6b', [0, 0.02, 0.172], [0.025, 0.018, 0.012]),
  ...[-0.06, 0.06].map((x) => cp('ear', GINGER, [x, 0.12, 0.05], [0.06, 0.06, 0.025], { rot: [0, 0, Math.PI / 4] })),
  ...[-0.045, 0.045].map((x) => cp('lid', '#3a2418', [x, 0.045, 0.148], [0.04, 0.008, 0.01])),
  cp('collar', colors.red, [0, -0.06, 0.03], [0.16, 0.03, 0.14], { shape: 'cyl' }),
]).get('solid')!
const catEyes = () => mergeParts(
  [-0.045, 0.045].map((x) => cp('eye', '#c8f060', [x, 0.045, 0.15], [0.035, 0.035, 0.012], { shape: 'ball', layer: 'lit' })),
).get('lit')!

function zzzTexture() {
  const c = document.createElement('canvas')
  c.width = 128
  c.height = 128
  const g = c.getContext('2d')!
  g.font = 'italic 800 56px "Barlow Condensed"'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.lineWidth = 8
  g.strokeStyle = colors.ink
  g.fillStyle = colors.cream
  g.strokeText('z', 64, 64)
  g.fillText('z', 64, 64)
  const tex = new CanvasTexture(c)
  tex.colorSpace = SRGBColorSpace
  return tex
}

/** Senegal flags, the LED ticker near Projets and the alley cat. */
export function Personal() {
  const time = useMemo(() => ({ value: 0 }), [])
  const built = useMemo(() => {
    const flags = new Mesh(flagGeometry(FLAGS), flagMaterial(time))
    flags.name = 'personal-flags'
    const ticker = new Mesh(tickerGeometry(), tickerMaterial(time))
    ticker.name = 'personal-ticker'
    const cat = new Group()
    cat.name = 'personal-cat'
    cat.position.set(...CAT.pos)
    cat.rotation.y = CAT.rotY
    const body = new Mesh(catBody(), cityMaterials.solid)
    const tail = new Mesh(catTail(), cityMaterials.solid)
    tail.position.set(0, 0.06, -0.18)
    const head = new Group()
    head.position.set(0, 0.14, 0.16)
    const headMesh = new Mesh(catHead(), cityMaterials.solid)
    const eyes = new Mesh(catEyes(), cityMaterials.lit)
    head.add(headMesh, eyes)
    const zMat = new MeshBasicMaterial({ map: zzzTexture(), transparent: true, depthWrite: false })
    const zzz = new Mesh(new PlaneGeometry(0.22, 0.22), zMat)
    cat.add(body, tail, head)
    return { flags, ticker, cat, tail, head, eyes, zzz, catState: { s: catStart() } }
  }, [time])

  useEffect(() => () => {
    for (const m of [built.flags, built.ticker, built.zzz]) {
      m.geometry.dispose()
      const mat = m.material as Material & { map?: { dispose(): void } | null; uniforms?: { map?: { value: { dispose(): void } } } }
      mat.map?.dispose()
      mat.uniforms?.map?.value.dispose()
      mat.dispose()
    }
    built.cat.traverse((o) => { if (o instanceof Mesh) o.geometry.dispose() })
  }, [built])

  const tmp = useMemo(() => new Vector3(), [])
  useFrame(({ clock, camera }, delta) => {
    const t = clock.elapsedTime
    time.value = t
    // the cat: only thinks when the player is around the alley's dead end
    const dist = tmp.set(...CAT.pos).distanceTo(playerState.position)
    if (dist > 25 && built.catState.s.mode === 'sleep') {
      built.zzz.visible = false
      return
    }
    const s = (built.catState.s = stepCat(built.catState.s, dist, Math.min(delta, 0.05)))
    const awake = s.mode === 'awake'
    // head: tucked on the paws asleep; up and turned towards the player awake
    const local = built.cat.worldToLocal(tmp.copy(playerState.position))
    const yaw = Math.max(-1, Math.min(1, Math.atan2(local.x, local.z)))
    built.head.rotation.set(0.55 * (1 - s.look), yaw * s.look, 0.35 * (1 - s.look))
    built.head.position.y = 0.08 + 0.06 * s.look
    built.eyes.visible = awake && s.look > 0.4
    built.tail.rotation.y = awake ? Math.sin(t * 3) * 0.5 : Math.sin(t * 0.6) * 0.08
    // floating z's while asleep
    built.zzz.visible = !awake
    if (!awake) {
      const k = (t * 0.5) % 1
      built.zzz.position.set(CAT.pos[0] + 0.1 + k * 0.15, CAT.pos[1] + 0.35 + k * 0.45, CAT.pos[2])
      built.zzz.scale.setScalar(0.6 + k * 0.6)
      ;(built.zzz.material as MeshBasicMaterial).opacity = Math.sin(k * Math.PI)
      built.zzz.quaternion.copy(camera.quaternion)
    }
  })

  return (
    <group name="Personal">
      <primitive object={built.flags} />
      <primitive object={built.ticker} />
      <primitive object={built.cat} />
      <primitive object={built.zzz} />
    </group>
  )
}
