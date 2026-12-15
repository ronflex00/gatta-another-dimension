import { Mesh, type Material, type Object3D } from 'three'

export type GlassesStyle = 'clear' | 'sun' | 'none'

/**
 * The GLB is one skinned mesh with one primitive per material (tools/blender/build_avatar.py joins
 * everything), so the glasses are told apart by material: one frame, two lens sets.
 */
const FRAME = ['toon_face_glasses', 'toon_face_glasses_gold']
const LENSES: Record<Exclude<GlassesStyle, 'none'>, readonly string[]> = {
  clear: ['toon_face_lens_clear'],
  sun: ['toon_face_lens_sun', 'toon_face_lens_glint'],
}
const ALL = [...FRAME, ...LENSES.clear, ...LENSES.sun]

export function applyGlasses(root: Object3D, style: GlassesStyle): void {
  root.traverse((o) => {
    if (!(o instanceof Mesh) || Array.isArray(o.material)) return
    const name = (o.material as Material).name
    if (!ALL.includes(name)) return
    o.visible = style !== 'none' && (FRAME.includes(name) || LENSES[style].includes(name))
  })
}
