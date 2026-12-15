/** Axis-aligned rectangle on the ground plane (metres, x east, z south). */
export interface Rect {
  x0: number
  z0: number
  x1: number
  z1: number
}

export const rect = (ax: number, az: number, bx: number, bz: number): Rect => ({
  x0: Math.min(ax, bx), z0: Math.min(az, bz), x1: Math.max(ax, bx), z1: Math.max(az, bz),
})

/** Strict overlap: rectangles that only share an edge do not overlap. */
export const overlaps = (a: Rect, b: Rect) => a.x0 < b.x1 && b.x0 < a.x1 && a.z0 < b.z1 && b.z0 < a.z1

export const contains = (r: Rect, x: number, z: number) => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1

export const inflate = (r: Rect, d: number): Rect => ({ x0: r.x0 - d, z0: r.z0 - d, x1: r.x1 + d, z1: r.z1 + d })

export const center = (r: Rect) => ({ x: (r.x0 + r.x1) / 2, z: (r.z0 + r.z1) / 2 })

export const size = (r: Rect) => ({ w: r.x1 - r.x0, d: r.z1 - r.z0 })
