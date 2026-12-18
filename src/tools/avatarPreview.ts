/**
 * Dev-only turnaround renderer for the generated avatars (not part of the production build).
 * /avatar-preview.html?variant=v1&view=sheet|front|threequarter|side|back|face
 * Rigged file: &src=/models/gatta-avatar.glb&clip=Walk&t=0.25 (t = fraction of the clip)
 * Glasses: &glasses=clear|sun|none (default clear, like the game)
 * Ball: &ball=1 shows the ball on the right-hand socket (Dribble / AimShot / Shoot before the release)
 * Proportions: &grid=1 draws a grid behind the model, one thick line per head height from the floor
 * Level of detail: &lod=far shows the light version (default near, like the game up close)
 * Posture: &plumb=1 draws the side-view plumb line (head, shoulders, hips, knees, ankles: red), the vertical
 *   through the ankles (white) and the centre of gravity dropped to the floor (yellow), over the model
 */
import {
  AnimationClip, AnimationMixer, Box3, BufferGeometry, CircleGeometry, Color, DirectionalLight, Float32BufferAttribute,
  Group, HemisphereLight, LineBasicMaterial, LineSegments, Mesh, MeshToonMaterial, PerspectiveCamera, Scene,
  SphereGeometry, Vector3, WebGLRenderer,
} from 'three'
import { lodManaged, lodVisible } from '../game/avatar/avatarLod'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { AVATAR_CLIPS, HAND_BONE, dribbleBallY, measureBallSocket } from '../game/avatar/ballSocket'
import { applyGlasses, type GlassesStyle } from '../game/avatar/glasses'
import { toonify } from '../game/avatar/toonify'
import { toonRamp } from '../game/render/toon'
import { postureOf } from '../game/avatar/posture'

const params = new URLSearchParams(location.search)
const variant = params.get('variant') ?? 'v1'
const view = params.get('view') ?? 'sheet'
const src = params.get('src') ?? (params.has('variant') ? `/models/variants/gatta-${variant}.glb` : '/models/gatta-avatar.glb')
const clipName = params.get('clip')
const clipT = Number(params.get('t') ?? '0')
const blink = params.get('blink')
const glasses = (params.get('glasses') ?? 'clear') as GlassesStyle
const showBall = params.get('ball') === '1'
/** hair=0 hides the locks (and the scalp) to judge the face and head shape */
const showHair = params.get('hair') !== '0'
const showGrid = params.get('grid') === '1'
const lod = params.get('lod') === 'far' ? 'far' : 'near'
const showPlumb = params.get('plumb') === '1'

/** Proportion grid: a thick line per head height (from the floor), thin halves, and the centre line. */
function proportionGrid(head: number, top: number) {
  const pos: number[] = []
  const thick: number[] = []
  for (let k = 0; k * head / 2 <= top + head; k++) {
    const y = (k * head) / 2
    ;(k % 2 === 0 ? thick : pos).push(-0.7, y, 0, 0.7, y, 0)
  }
  pos.push(0, 0, 0, 0, top + head / 2, 0)
  const lines = (v: number[], color: string, opacity: number) => {
    const g = new BufferGeometry()
    g.setAttribute('position', new Float32BufferAttribute(v, 3))
    return new LineSegments(g, new LineBasicMaterial({ color, transparent: true, opacity }))
  }
  const grid = new Group()
  grid.add(lines(pos, '#c9b8d8', 0.25), lines(thick, '#ffd27a', 0.7))
  return grid
}
const VIEWS: Record<string, { yaw: number; target: number; dist: number }> = {
  front: { yaw: 0, target: 0.95, dist: 6.4 },
  threequarter: { yaw: Math.PI / 4, target: 0.95, dist: 6.4 },
  side: { yaw: Math.PI / 2, target: 0.95, dist: 6.4 },
  rside: { yaw: -Math.PI / 2, target: 0.95, dist: 6.4 },
  rthreequarter: { yaw: -Math.PI / 4, target: 0.95, dist: 6.4 },
  back: { yaw: Math.PI, target: 0.95, dist: 6.4 },
  face: { yaw: 0.25, target: 1.6, dist: 1.5 },
  facefront: { yaw: 0, target: 1.6, dist: 1.5 },
  faceside: { yaw: Math.PI / 2, target: 1.6, dist: 1.5 },
  neckback: { yaw: Math.PI, target: 1.4, dist: 1.3 },
  face34: { yaw: -Math.PI / 4, target: 1.6, dist: 1.4 },
  faceclose: { yaw: 0.3, target: 1.62, dist: 0.75 },
  faceprofile: { yaw: -Math.PI / 2, target: 1.6, dist: 1.4 },
  hands: { yaw: 0.35, target: 0.95, dist: 1.6 },
  feet: { yaw: 0.45, target: 0.2, dist: 1.7 },
}

const renderer = new WebGLRenderer({ antialias: true })
renderer.setPixelRatio(1)
renderer.setSize(innerWidth, innerHeight)
renderer.shadowMap.enabled = true
renderer.setScissorTest(true)
document.body.appendChild(renderer.domElement)

const scene = new Scene()
scene.background = new Color('#33263a')
scene.add(new HemisphereLight('#ffd9b0', '#2e2333', 1.3))
const sun = new DirectionalLight('#ffe2bd', 2.6)
sun.position.set(4, 7, 6)
sun.castShadow = true
sun.shadow.mapSize.set(1024, 1024)
scene.add(sun)
const ground = new Mesh(new CircleGeometry(1.2, 48), new MeshToonMaterial({ color: '#5a4e55', gradientMap: toonRamp }))
ground.rotation.x = -Math.PI / 2
ground.receiveShadow = true
scene.add(ground)

function cameraFor(name: string, aspect: number) {
  const v = VIEWS[name] ?? VIEWS.front!
  const cam = new PerspectiveCamera(22, aspect, 0.05, 50)
  cam.position.set(Math.sin(v.yaw) * v.dist, v.target + 0.08, Math.cos(v.yaw) * v.dist)
  cam.lookAt(new Vector3(0, v.target, 0))
  return cam
}

new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).load(src, (gltf) => {
  toonify(gltf.scene)
  applyGlasses(gltf.scene, glasses)
  gltf.scene.traverse((o) => {
    const m = (o as { material?: { name?: string } }).material
    if (!m?.name || o.name === '__outline') return
    if (lodManaged(m.name)) o.visible = lodVisible(m.name, lod)
    if (!showHair && (m.name.startsWith('toon_locks') || m.name === 'toon_scalp')) o.visible = false
  })
  const clips = gltf.animations.map((c) => c.name)
  const socket = showBall ? measureBallSocket(gltf.scene, gltf.animations) : null
  if (clipName) {
    const clip = AnimationClip.findByName(gltf.animations, clipName)
    if (!clip) throw new Error(`clip ${clipName} not in [${clips.join(', ')}]`)
    const mixer = new AnimationMixer(gltf.scene)
    mixer.clipAction(clip).play()
    mixer.update(clip.duration * clipT)
  }
  const held = clipName === 'Dribble' || clipName === 'AimShot' || (clipName === 'Shoot' && clipT * AVATAR_CLIPS.clips.Shoot.duration <= AVATAR_CLIPS.shootRelease)
  if (socket && held) {
    gltf.scene.updateMatrixWorld(true)
    const p = gltf.scene.getObjectByName(HAND_BONE)!.localToWorld(socket.clone())
    if (clipName === 'Dribble') p.y = dribbleBallY(clipT, p.y, AVATAR_CLIPS.dribble.ballAtTop[1]!)
    const ball = new Mesh(new SphereGeometry(0.12, 24, 16), new MeshToonMaterial({ color: '#e0702a', gradientMap: toonRamp }))
    ball.position.copy(p)
    ball.castShadow = true
    scene.add(ball)
  }
  if (blink) for (const n of ['Eye_L', 'Eye_R']) { const e = gltf.scene.getObjectByName(n); if (e) e.scale.y = Number(blink) }
  gltf.scene.traverse((o) => {
    if ((o as Mesh).isMesh) (o as Mesh).castShadow = true
  })
  scene.add(gltf.scene)
  let grid: Group | null = null
  if (showGrid) {
    // head height = crown (top of the skin) - chin (the Head bone sits at the jaw line)
    gltf.scene.updateMatrixWorld(true)
    const skin: Mesh[] = []
    gltf.scene.traverse((o) => { if ((o as Mesh).isMesh && ((o as Mesh).material as { name: string }).name.startsWith('toon_skin')) skin.push(o as Mesh) })
    const box = new Box3()
    for (const m of skin) box.union(new Box3().setFromObject(m, true))
    const chin = gltf.scene.getObjectByName('Head')!.getWorldPosition(new Vector3()).y
    const head = box.max.y - chin
    grid = proportionGrid(head, box.max.y)
    scene.add(grid)
    Object.assign(window, { __heads: box.max.y / head, __head: head, __height: box.max.y })
  }
  if (showPlumb) {
    gltf.scene.updateMatrixWorld(true)
    const p = postureOf((n) => gltf.scene.getObjectByName(n)!.getWorldPosition(new Vector3()))
    const seg = (pts: number[], color: string) => {
      const g = new BufferGeometry()
      g.setAttribute('position', new Float32BufferAttribute(pts, 3))
      const l = new LineSegments(g, new LineBasicMaterial({ color, depthTest: false, transparent: true }))
      l.renderOrder = 10
      scene.add(l)
    }
    const line: number[] = []
    for (let i = 1; i < p.line.length; i++) {
      const a = p.line[i - 1]!, b = p.line[i]!
      line.push(0, a.y, a.z, 0, b.y, b.z)
    }
    seg(line, '#ff3b3b')
    const ankle = p.line[p.line.length - 1]!
    seg([0, 0, ankle.z, 0, 1.85, ankle.z], '#ffffff')
    seg([0, p.cog.y, p.cog.z, 0, 0, p.cog.z, -0.05, 0.005, p.cog.z, 0.05, 0.005, p.cog.z], '#ffd400')
    Object.assign(window, { __posture: { ...p, line: undefined } })
  }
  const w = innerWidth
  const h = innerHeight
  const views = view === 'sheet' ? ['front', 'threequarter', 'side', 'back'] : [view]
  const cw = w / views.length
  views.forEach((name, i) => {
    const cam = cameraFor(name, cw / h)
    if (grid) {
      // stand the grid behind the model, facing this camera
      const yaw = (VIEWS[name] ?? VIEWS.front!).yaw
      grid.rotation.y = yaw
      grid.position.set(-Math.sin(yaw) * 0.45, 0, -Math.cos(yaw) * 0.45)
    }
    renderer.setViewport(i * cw, 0, cw, h)
    renderer.setScissor(i * cw, 0, cw, h)
    renderer.render(scene, cam)
  })
  let tris = 0
  gltf.scene.traverse((o) => {
    const g = (o as Mesh).geometry
    if ((o as Mesh).isMesh && g && o.name !== '__outline') tris += (g.index ? g.index.count : g.attributes.position!.count) / 3
  })
  Object.assign(window, { __ready: true, __tris: tris, __clips: clips })
}, undefined, (e) => {
  Object.assign(window, { __error: String(e) })
})
