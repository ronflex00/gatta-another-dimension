/**
 * Runs in the page (pass it to page.evaluate): the gap between the real sneaker soles and the visible
 * floor under them. For each foot, the lowest skinned vertex of the sole mesh in its rear third (heel)
 * and in the rest (front), then a ray straight down from it against the world's opaque meshes (avatar
 * excluded). Gap in metres: positive hovers, negative sinks. Needs `?debug` (window.__gatta).
 */
export function soleGaps() {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const g = (window as any).__gatta
  const avatar = g.scene.getObjectByName('GattaAvatar')
  if (!avatar) return null
  const V = g.camera.position.constructor
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const inAvatar = (o: any) => { for (let q = o; q; q = q.parent) if (q === avatar) return true; return false }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const world: any[] = [], soles: any[] = []
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  g.scene.traverse((o: any) => { if (o.isMesh && o.visible && !inAvatar(o) && !o.material?.transparent) world.push(o) })
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  avatar.traverse((o: any) => { if (o.isSkinnedMesh && o.material?.name === 'toon_shoe_sole') soles.push(o) })
  avatar.updateWorldMatrix(true, true)
  const inv = avatar.matrixWorld.clone().invert()
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const feet: Record<string, { w: any; z: number }[]> = { L: [], R: [] }
  const v = new V(), loc = new V()
  for (const m of soles) {
    const pos = m.geometry.attributes.position
    for (let i = 0; i < pos.count; i++) {
      m.getVertexPosition(i, v)
      v.applyMatrix4(m.matrixWorld)
      loc.copy(v).applyMatrix4(inv)
      feet[loc.x > 0 ? 'L' : 'R']!.push({ w: v.clone(), z: loc.z })
    }
  }
  const ray = new g.Raycaster()
  const down = new V(0, -1, 0)
  const res: Record<string, { gap: number; floor: number } | null> = {}
  for (const [side, pts] of Object.entries(feet)) {
    if (!pts.length) return null
    const zs = pts.map((p) => p.z), z0 = Math.min(...zs), z1 = Math.max(...zs), cut = z0 + (z1 - z0) / 3
    for (const [part, sel] of [['heel', (p: { z: number }) => p.z < cut], ['front', (p: { z: number }) => p.z >= cut]] as const) {
      const low = pts.filter(sel).reduce((a, b) => (b.w.y < a.w.y ? b : a))
      ray.set(new V(low.w.x, low.w.y + 1.5, low.w.z), down)
      const hit = ray.intersectObjects(world, false)[0]
      res[`${side}.${part}`] = hit ? { gap: low.w.y - hit.point.y, floor: hit.point.y } : null
    }
  }
  return res
}
