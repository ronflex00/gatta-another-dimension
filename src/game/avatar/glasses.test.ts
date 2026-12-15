import { Group, Mesh, MeshStandardMaterial } from 'three'
import { describe, expect, it } from 'vitest'
import { AVATAR } from './characterConfig'
import { applyGlasses } from './glasses'

/** The shipped GLB is one skinned mesh split into one primitive per material (names are lost). */
function avatar() {
  const root = new Group()
  for (const mat of ['toon_skin', 'toon_face_glasses', 'toon_face_glasses_gold', 'toon_face_lens_clear', 'toon_face_lens_sun', 'toon_face_lens_glint']) {
    const m = new MeshStandardMaterial()
    m.name = mat
    const prim = new Mesh(undefined, m)
    prim.name = `Gatta_${root.children.length}`
    root.add(prim)
  }
  return root
}
const shown = (root: Group) =>
  root.children.filter((c) => c.visible).map((c) => ((c as Mesh).material as MeshStandardMaterial).name).sort()

describe('applyGlasses', () => {
  it('defaults to the clear glasses', () => {
    expect(AVATAR.glasses).toBe('clear')
  })

  it('shows the frame with clear lenses', () => {
    const r = avatar()
    applyGlasses(r, 'clear')
    expect(shown(r)).toEqual(['toon_face_glasses', 'toon_face_glasses_gold', 'toon_face_lens_clear', 'toon_skin'])
  })

  it('swaps to dark lenses and the red glint for sunglasses', () => {
    const r = avatar()
    applyGlasses(r, 'sun')
    expect(shown(r)).toEqual(['toon_face_glasses', 'toon_face_glasses_gold', 'toon_face_lens_glint', 'toon_face_lens_sun', 'toon_skin'])
  })

  it('can hide the glasses entirely', () => {
    const r = avatar()
    applyGlasses(r, 'none')
    expect(shown(r)).toEqual(['toon_skin'])
  })

  it('works after toonify renamed nothing but swapped the material', () => {
    const r = avatar()
    applyGlasses(r, 'sun')
    applyGlasses(r, 'clear')
    expect(shown(r)).toContain('toon_face_lens_clear')
    expect(shown(r)).not.toContain('toon_face_lens_sun')
  })
})
