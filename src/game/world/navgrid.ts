import type { Rect } from './rect'

export interface FillResult {
  count: number
  /** True if the fill reached the edge of the bounds (the area is not closed). */
  touchesBorder: boolean
  reaches(x: number, z: number): boolean
  cells(): Iterable<{ x: number; z: number }>
}

/** 4-neighbour flood fill on a grid of `cell` metres, sampling `blocked` at cell centres. */
export function floodFill(start: { x: number; z: number }, bounds: Rect, cell: number, blocked: (x: number, z: number) => boolean): FillResult {
  const cols = Math.ceil((bounds.x1 - bounds.x0) / cell)
  const rows = Math.ceil((bounds.z1 - bounds.z0) / cell)
  const seen = new Uint8Array(cols * rows)
  const cx = (i: number) => bounds.x0 + (i + 0.5) * cell
  const cz = (j: number) => bounds.z0 + (j + 0.5) * cell
  const toI = (x: number) => Math.floor((x - bounds.x0) / cell)
  const toJ = (z: number) => Math.floor((z - bounds.z0) / cell)
  let count = 0
  let touchesBorder = false
  const si = toI(start.x)
  const sj = toJ(start.z)
  const stack: number[] = []
  if (si >= 0 && sj >= 0 && si < cols && sj < rows && !blocked(cx(si), cz(sj))) {
    seen[sj * cols + si] = 1
    stack.push(si, sj)
  }
  while (stack.length) {
    const j = stack.pop()!
    const i = stack.pop()!
    count++
    if (i === 0 || j === 0 || i === cols - 1 || j === rows - 1) touchesBorder = true
    for (const [ni, nj] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]] as const) {
      if (ni < 0 || nj < 0 || ni >= cols || nj >= rows) continue
      const k = nj * cols + ni
      if (seen[k] || blocked(cx(ni), cz(nj))) continue
      seen[k] = 1
      stack.push(ni, nj)
    }
  }
  return {
    count,
    touchesBorder,
    reaches: (x, z) => {
      const i = toI(x)
      const j = toJ(z)
      return i >= 0 && j >= 0 && i < cols && j < rows && seen[j * cols + i] === 1
    },
    *cells() {
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) if (seen[j * cols + i]) yield { x: cx(i), z: cz(j) }
    },
  }
}
