import {
  BackSide, Mesh, MeshBasicMaterial, MeshToonMaterial, SkinnedMesh,
  type Material, type MeshStandardMaterial, type Object3D,
} from 'three'
import { colors } from '../../design/tokens'
import { toonRamp } from '../render/toon'

export const OUTLINE_NAME = '__outline'
/**
 * Outline thickness (vertices pushed along their normal), from the avatar's distance to the camera:
 * a fine line in close-ups, still readable from the game camera and far away.
 */
export const OUTLINE = { perMetre: 0.0016, min: 0.0018, max: 0.0075 } as const
/** Width of the outline for an object `depth` metres in front of the camera. */
export const outlineWidth = (depth: number) => Math.min(OUTLINE.max, Math.max(OUTLINE.min, depth * OUTLINE.perMetre))
/** Thin parts get a thinner line than the body (relative to the width above). */
const OUTLINE_SCALE: Record<string, number> = { toon_locks: 0.5, toon_scalp: 0.6, toon_metal: 0.6, toon_shoe_lace: 0.6 }

/** How a fabric takes the light on top of the 3-step toon ramp. */
export interface SurfaceLook {
  id: string
  /** Hue of the shadows (multiplied in, at constant luminance): never a plain grey. */
  shadow: readonly [number, number, number]
  /** How much of that hue the shadows take, 0-1. */
  tint: number
  /** Warmth added to the lit side (skin), multiplier per channel. */
  warm: readonly [number, number, number]
  /** Rim light strength on the silhouette. */
  rim: number
  /** Cel highlight strength and size (0 = matte). */
  spec: number
  specSize: number
  /** Thin rings along the locks (the texture of locs). */
  grooves: boolean
  /**
   * Face lighting, for the skin and the face only. A three.js light cannot light one object, so the
   * shader adds a soft light from the camera: it follows the character.
   * `fill`: strength of that light on the parts facing the camera.
   * `floor`: the least light the face keeps, as a fraction of its own colour (backlit by the shop windows).
   * `hueLock`: 0-1, how much the shade keeps the skin's own hue instead of the neons' or the ground's.
   */
  fill: number
  floor: number
  hueLock: number
}

const COOL: SurfaceLook['shadow'] = [0.4, 0.33, 0.6]
/** No face lighting: the clothes and the hair take the scene's light as it is. */
const SCENE_LIT = { fill: 0, floor: 0, hueLock: 0 } as const
const FACE_LIT = { fill: 0.32, floor: 0.42, hueLock: 0.6 } as const
const NEUTRAL: SurfaceLook['warm'] = [1, 1, 1]
const CLOTH = { shadow: COOL, tint: 0.45, rim: 0.1 } as const
const LOOKS: Record<string, Omit<SurfaceLook, 'id'>> = {
  skin: { shadow: [0.58, 0.22, 0.16], tint: 0.55, warm: [1.07, 1, 0.92], rim: 0.14, spec: 0, specSize: 0, grooves: false, ...FACE_LIT },
  // Warm umber shadows with a hint of mauve: deep skin stays brown in the shade, never red or grey.
  skinWarm: { shadow: [0.5, 0.36, 0.33], tint: 0.4, warm: [1.04, 1, 0.95], rim: 0.12, spec: 0, specSize: 0, grooves: false, ...FACE_LIT },
  // Every garment, sneakers included, shades the same way: one shadow hue and strength, one rim, so the
  // varsity, the cargo and the shoes read as one character. Only the highlights differ by material.
  leather: { ...CLOTH, warm: NEUTRAL, spec: 0.05, specSize: 0.03, grooves: false, ...SCENE_LIT },
  cotton: { ...CLOTH, warm: NEUTRAL, spec: 0, specSize: 0, grooves: false, ...SCENE_LIT },
  // Sneakers: white stays white under the violet sky and the pink ground bounce (the hue lock).
  rubber: { ...CLOTH, warm: NEUTRAL, spec: 0.04, specSize: 0.12, grooves: false, ...SCENE_LIT, hueLock: 0.8 },
  sneaker: { ...CLOTH, warm: NEUTRAL, spec: 0, specSize: 0, grooves: false, ...SCENE_LIT, hueLock: 0.8 },
  metal: { shadow: [0.5, 0.38, 0.26], tint: 0.3, warm: NEUTRAL, rim: 0.2, spec: 0.65, specSize: 0.035, grooves: false, ...SCENE_LIT },
  plastic: { shadow: COOL, tint: 0.4, warm: NEUTRAL, rim: 0.12, spec: 0.3, specSize: 0.06, grooves: false, ...SCENE_LIT },
  hair: { shadow: [0.38, 0.2, 0.2], tint: 0.5, warm: NEUTRAL, rim: 0.04, spec: 0.05, specSize: 0.08, grooves: false, ...SCENE_LIT },
  face: { shadow: [0.58, 0.22, 0.16], tint: 0.4, warm: NEUTRAL, rim: 0, spec: 0, specSize: 0, grooves: false, ...FACE_LIT, fill: 0.16, floor: 0.35, hueLock: 0.5 },
}

/** The look of a toon_* material, from its name (build_avatar.py roles). */
export function surfaceLook(name: string): SurfaceLook {
  const role = name.replace(TOON_PREFIX, '')
  const kind =
    role === 'skin' ? 'skin'
    : role === 'skin_warm' ? 'skinWarm'
    : role === 'metal' || role.startsWith('face_glasses') ? 'metal'
    : role === 'shoe_sole' ? 'rubber'
    : role === 'shoe_upper' || role === 'shoe_tongue' || role === 'shoe_lace' ? 'sneaker'
    : role.startsWith('acc_') ? 'plastic'
    : role === 'locks' || role === 'scalp' ? 'hair'
    : role.startsWith('face_') ? 'face'
    : role.startsWith('top_') && !role.endsWith('_fold') ? 'leather'
    : 'cotton'
  return { id: kind + (role === 'locks' ? '+grooves' : ''), ...LOOKS[kind]!, grooves: role === 'locks' }
}

/** Declared once, whichever patch (grooves, lock sway) comes first. */
export const LOCK_ATTRIBUTES = /* glsl */ `
#ifndef LOCK_ATTRIBUTES
#define LOCK_ATTRIBUTES
attribute float _lockt;
attribute float _lockphase;
#endif`

const v3 = (c: readonly number[]) => `vec3(${c.map((x) => x.toFixed(3)).join(', ')})`

/** Adds the look to a toon material: tinted shadows, warmth, rim light, cel highlight, lock grooves. */
function applyLook(m: MeshToonMaterial, look: SurfaceLook) {
  m.userData.look = look.id
  m.onBeforeCompile = (shader) => {
    if (look.grooves) {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>${LOCK_ATTRIBUTES}\nvarying float vLockRing;`)
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLockRing = _lockt * 15.0 + _lockphase * 3.0;')
    }
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
uniform vec3 uShadowTint;
${look.grooves ? 'varying float vLockRing;' : ''}`)
      .replace('#include <opaque_fragment>', `{
  vec3 lumW = vec3(0.2126, 0.7152, 0.0722);
  ${look.hueLock > 0 ? `{ // hueLock: the surface's own hue in the shade (skin stays brown, white stays white)
    float lum = dot(outgoingLight, lumW);
    vec3 own = diffuseColor.rgb * (lum / max(dot(diffuseColor.rgb, lumW), 1e-3));
    outgoingLight = mix(outgoingLight, own, ${look.hueLock.toFixed(3)});
  }` : ''}
  ${look.floor > 0 ? `outgoingLight = max(outgoingLight, diffuseColor.rgb * ${look.floor.toFixed(3)});` : ''}
  ${look.fill > 0 ? `{ // faceFill: a soft light from the camera
    float toCam = clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
    outgoingLight += diffuseColor.rgb * ${look.fill.toFixed(3)} * smoothstep(0.2, 0.9, toCam);
  }` : ''}
  float l = dot(outgoingLight, lumW) / max(dot(diffuseColor.rgb, lumW), 1e-3);
  float lit = smoothstep(0.35, 0.9, l);
  vec3 tintN = uShadowTint / max(dot(uShadowTint, lumW), 1e-3);
  outgoingLight *= mix(vec3(1.0), mix(tintN, vec3(1.0), lit), ${look.tint.toFixed(3)});
  outgoingLight *= mix(vec3(1.0), ${v3(look.warm)}, lit);
  float facing = clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
  outgoingLight += vec3(1.0, 0.86, 0.7) * smoothstep(0.66, 0.72, 1.0 - facing) * ${look.rim.toFixed(3)} * (0.35 + 0.65 * lit);
  ${look.spec > 0 ? `float hl = dot(normal, normalize(vec3(-0.35, 0.55, 0.76)));
  outgoingLight += vec3(1.0, 0.95, 0.88) * smoothstep(${(1 - look.specSize).toFixed(3)}, ${(1 - look.specSize + 0.012).toFixed(3)}, hl) * ${look.spec.toFixed(3)} * (0.3 + 0.7 * lit);` : ''}
  ${look.grooves ? 'outgoingLight *= mix(0.8, 1.0, step(0.24, fract(vLockRing)));' : ''}
}
#include <opaque_fragment>`)
    shader.uniforms.uShadowTint = { value: look.shadow }
  }
  m.customProgramCacheKey = () => `look:${look.id}`
}

const TOON_PREFIX = 'toon_'
/** Small, already-dark face details: an outline would only thicken them. */
const NO_OUTLINE_PREFIX = 'toon_face_'
/** Lines drawn on the clothes (folds, placket seam): an outline would only thicken them. */
const DRAWN_LINE = /^toon_\w+_fold$/
/** Clear glasses lenses (build_avatar.py): the only see-through avatar material. */
const CLEAR_LENS = 'toon_face_lens_clear'

/**
 * Inverted-hull outline material (back faces pushed out along the normal), as wide as
 * `outlineWidth` for the object's distance to the camera, times `scale`.
 */
export function createOutlineMaterial(scale = 1): MeshBasicMaterial {
  const m = new MeshBasicMaterial({ color: colors.ink, side: BackSide })
  m.name = 'outline'
  m.userData.outlineScale = scale
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
{
  float depth = max(-(modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0)).z, 0.0);
  transformed += normalize(normal) * clamp(depth * ${OUTLINE.perMetre.toFixed(5)}, ${OUTLINE.min.toFixed(5)}, ${OUTLINE.max.toFixed(5)}) * ${scale.toFixed(3)};
}`,
    )
  }
  m.customProgramCacheKey = () => `outline:${scale}`
  return m
}

const outlines = new Map<number, MeshBasicMaterial>()
const outlineFor = (scale: number) => {
  let m = outlines.get(scale)
  if (!m) outlines.set(scale, (m = createOutlineMaterial(scale)))
  return m
}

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
      applyLook(toon, surfaceLook(src.name))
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
    const outlined = mats.some((m) => m.name.startsWith(TOON_PREFIX) && !m.name.startsWith(NO_OUTLINE_PREFIX) && !DRAWN_LINE.test(m.name))
    if (!outlined || mesh.children.some((c) => c.name === OUTLINE_NAME)) continue
    const outlineMaterial = outlineFor(OUTLINE_SCALE[mats[0]!.name] ?? 1)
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
