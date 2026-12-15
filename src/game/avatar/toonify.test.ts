import { BoxGeometry, Color, Group, Mesh, MeshStandardMaterial, MeshToonMaterial } from 'three'
import { describe, expect, it } from 'vitest'
import { OUTLINE_NAME, toonify } from './toonify'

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
})
