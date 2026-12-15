import {
  BackSide, Mesh, MeshBasicMaterial, MeshToonMaterial, SkinnedMesh,
  type Material, type MeshStandardMaterial, type Object3D,
} from 'three'
import { colors } from '../../design/tokens'
import { toonRamp } from '../render/toon'

export const OUTLINE_NAME = '__outline'
/** Outline thickness in metres (vertices pushed along their normal). */
export const OUTLINE_WIDTH = 0.0065

const TOON_PREFIX = 'toon_'
/** Small, already-dark face details: an outline would only thicken them. */
const NO_OUTLINE_PREFIX = 'toon_face_'
/** Clear glasses lenses (build_avatar.py): the only see-through avatar material. */
const CLEAR_LENS = 'toon_face_lens_clear'

/** Inverted-hull outline material (back faces pushed out along the normal). */
export function createOutlineMaterial(): MeshBasicMaterial {
  const m = new MeshBasicMaterial({ color: colors.ink, side: BackSide })
  m.name = 'outline'
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>\ntransformed += normalize(normal) * ${OUTLINE_WIDTH.toFixed(5)};`,
    )
  }
  return m
}

const outlineMaterial = createOutlineMaterial()

/**
 * Converts the GLB's flat toon_* materials into 3-step MeshToonMaterials (one per name) and
 * adds an inverted-hull outline (works for skinned meshes too). Safe to call twice.
 */
export function toonify(root: Object3D): void {
  const cache = new Map<string, MeshToonMaterial>()
  const convert = (src: Material): Material => {
    if (src instanceof MeshToonMaterial || !src.name.startsWith(TOON_PREFIX)) return src
    let toon = cache.get(src.name)
    if (!toon) {
      toon = new MeshToonMaterial({ color: (src as MeshStandardMaterial).color.clone(), gradientMap: toonRamp })
      toon.name = src.name
      if (src.name === CLEAR_LENS) {
        // lightly tinted glass: see the eyes through it, never hide what is behind
        toon.transparent = true
        toon.opacity = 0.28
        toon.depthWrite = false
      }
      cache.set(src.name, toon)
    }
    return toon
  }

  const meshes: Mesh[] = []
  root.traverse((o) => {
    if (o instanceof Mesh && o.name !== OUTLINE_NAME) meshes.push(o)
  })

  for (const mesh of meshes) {
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
    const converted = mats.map(convert)
    mesh.material = Array.isArray(mesh.material) ? converted : (converted[0] as Material)
    const outlined = mats.some((m) => m.name.startsWith(TOON_PREFIX) && !m.name.startsWith(NO_OUTLINE_PREFIX))
    if (!outlined || mesh.children.some((c) => c.name === OUTLINE_NAME)) continue
    let shell: Mesh
    if (mesh instanceof SkinnedMesh) {
      const s = new SkinnedMesh(mesh.geometry, outlineMaterial)
      s.bind(mesh.skeleton, mesh.bindMatrix)
      shell = s
    } else {
      shell = new Mesh(mesh.geometry, outlineMaterial)
    }
    shell.name = OUTLINE_NAME
    shell.raycast = () => {}
    mesh.castShadow = true
    mesh.add(shell)
  }
}
