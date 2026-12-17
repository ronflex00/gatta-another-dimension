import { BoxGeometry, Color, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, MeshToonMaterial } from 'three'
import { describe, expect, it } from 'vitest'
import { OUTLINE, OUTLINE_NAME, outlineWidth, surfaceLook, toonify } from './toonify'

const meshWith = (name: string, color = '#ff0000') => {
  const m = new MeshStandardMaterial({ color: new Color(color) })
  m.name = name
  return new Mesh(new BoxGeometry(), m)
}

describe('toonify', () => {
  it('turns toon_* materials into toon materials of the same colour', () => {
    const root = new Group()
    const mesh = meshWith('toon_skin', '#5c3522')
    const before = (mesh.material as MeshStandardMaterial).color.clone()
    root.add(mesh)
    toonify(root)
    expect(mesh.material).toBeInstanceOf(MeshToonMaterial)
    expect((mesh.material as unknown as MeshToonMaterial).color.equals(before)).toBe(true)
  })

  it('shares one toon material per source material name', () => {
    const root = new Group()
    const a = meshWith('toon_top_red')
    const b = meshWith('toon_top_red')
    root.add(a, b)
    toonify(root)
    expect(a.material).toBe(b.material)
  })

  it('adds an outline shell to body parts', () => {
    const root = new Group()
    const mesh = meshWith('toon_locks')
    root.add(mesh)
    toonify(root)
    expect(mesh.children.some((c) => c.name === OUTLINE_NAME)).toBe(true)
  })

  it('does not outline small face details', () => {
    const root = new Group()
    const eye = meshWith('toon_face_iris')
    root.add(eye)
    toonify(root)
    expect(eye.children).toHaveLength(0)
    expect(eye.material).toBeInstanceOf(MeshToonMaterial)
  })

  it('leaves materials that are not toon_* untouched', () => {
    const root = new Group()
    const mesh = meshWith('glass')
    root.add(mesh)
    toonify(root)
    expect(mesh.material).toBeInstanceOf(MeshStandardMaterial)
  })

  it('is idempotent: no second outline when run twice', () => {
    const root = new Group()
    const mesh = meshWith('toon_skin')
    root.add(mesh)
    toonify(root)
    toonify(root)
    expect(mesh.children.filter((c) => c.name === OUTLINE_NAME)).toHaveLength(1)
  })

  it('makes clear glasses lenses see-through (tinted), without an outline', () => {
    const root = new Group()
    const lens = meshWith('toon_face_lens_clear', '#a9c4d6')
    root.add(lens)
    toonify(root)
    const m = lens.material as unknown as MeshToonMaterial
    expect(m.transparent).toBe(true)
    expect(m.opacity).toBeGreaterThan(0.1)
    expect(m.opacity).toBeLessThan(0.5)
    expect(m.depthWrite).toBe(false)
    expect(lens.children).toHaveLength(0)
  })

  it('keeps sunglasses lenses opaque', () => {
    const root = new Group()
    const lens = meshWith('toon_face_lens_sun', '#120e16')
    root.add(lens)
    toonify(root)
    expect((lens.material as unknown as MeshToonMaterial).transparent).toBe(false)
  })

  it('gives each fabric its own shading: warm skin shadows, metal shines most, cotton stays matte', () => {
    const skin = surfaceLook('toon_skin')
    expect(skin.shadow[0]).toBeGreaterThan(skin.shadow[2]) // warm, not grey
    expect(skin.rim).toBeGreaterThan(0)
    expect(skin.spec).toBe(0) // a highlight on skin reads as plastic
    const metal = surfaceLook('toon_metal')
    const leather = surfaceLook('toon_top_ink')
    const cotton = surfaceLook('toon_cream')
    const rubber = surfaceLook('toon_shoe_sole')
    expect(metal.spec).toBeGreaterThan(leather.spec)
    expect(leather.spec).toBeGreaterThan(rubber.spec)
    expect(rubber.spec).toBeGreaterThan(cotton.spec)
    expect(cotton.spec).toBe(0)
    expect(surfaceLook('toon_face_glasses_gold').spec).toBe(metal.spec)
    expect(surfaceLook('toon_locks').grooves).toBe(true)
  })

  it('gives the warm skin tinted shadows that are neither red nor grey', () => {
    const warm = surfaceLook('toon_skin_warm')
    const [r, g, b] = warm.shadow
    expect(r).toBeGreaterThan(b) // warm side of the hue circle
    expect(g / r).toBeGreaterThan(0.6) // not red: green stays close to red (umber, not vermilion)
    expect(Math.max(r, g, b) / Math.min(r, g, b)).toBeLessThan(1.8) // low saturation...
    expect(Math.max(r, g, b) - Math.min(r, g, b)).toBeGreaterThan(0.08) // ...but tinted, not grey
    expect(warm.rim).toBeLessThan(surfaceLook('toon_skin').rim) // a softer rim keeps the face legible
    expect(warm.spec).toBe(0)
    expect(warm.id).not.toBe(surfaceLook('toon_skin').id) // its own shader program
  })

  it('patches the toon shader with the look (one program per look)', () => {
    const root = new Group()
    const a = meshWith('toon_skin')
    const b = meshWith('toon_metal')
    root.add(a, b)
    toonify(root)
    const ma = a.material as unknown as MeshToonMaterial
    const mb = b.material as unknown as MeshToonMaterial
    expect(ma.customProgramCacheKey()).not.toBe(mb.customProgramCacheKey())
    const shader = { vertexShader: '#include <common>\n#include <begin_vertex>', fragmentShader: '#include <common>\n#include <opaque_fragment>', uniforms: {} }
    ma.onBeforeCompile(shader as never, undefined as never)
    expect(shader.fragmentShader).toContain('uShadowTint')
    expect(shader.fragmentShader).toContain('#include <opaque_fragment>')
  })

  it('draws a thinner outline up close and keeps it readable far away', () => {
    expect(outlineWidth(1.4)).toBeLessThan(outlineWidth(4.2))
    expect(outlineWidth(0.3)).toBe(OUTLINE.min)
    expect(outlineWidth(50)).toBe(OUTLINE.max)
    expect(outlineWidth(1.4)).toBeLessThan(0.004) // face close-up: fine line
  })

  it('gives the locks a finer outline than the body', () => {
    const root = new Group()
    const locks = meshWith('toon_locks')
    const body = meshWith('toon_top_ink')
    root.add(locks, body)
    toonify(root)
    const shell = (m: Mesh) => m.children.find((c) => c.name === OUTLINE_NAME) as Mesh
    const lw = (shell(locks).material as MeshBasicMaterial).userData.outlineScale as number
    const bw = (shell(body).material as MeshBasicMaterial).userData.outlineScale as number
    expect(lw).toBeLessThan(bw)
  })
})
