// @vitest-environment node
import { readFileSync, statSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * The main chunk is what the title screen, the recruiter mode and the phone page download. three.js,
 * React Three Fiber and Rapier belong to the 3D chunk (`import('./game/Game')`): a static import that
 * reaches them from the app shell drags them into the main chunk.
 */
const HEAVY = /^(three|three\/.*|@react-three\/.*|@dimforge\/.*|postprocessing)$/

const SRC = resolve(__dirname)
const STATIC_IMPORT = /^\s*(?:import|export)\s+(?!type\b)(?:[^'"]*?\sfrom\s+)?['"]([^'"]+)['"]/gm

function resolveLocal(from: string, spec: string): string | null {
  const base = resolve(dirname(from), spec)
  for (const ext of ['', '.ts', '.tsx', '/index.ts', '/index.tsx']) {
    if (statSync(base + ext, { throwIfNoEntry: false })?.isFile()) return base + ext
  }
  return null
}

/** Modules statically reachable from `entry`, with the chain that reaches each heavy package. */
function heavyChains(entry: string): string[] {
  const seen = new Set<string>()
  const found: string[] = []
  const walk = (file: string, chain: string[]) => {
    if (seen.has(file)) return
    seen.add(file)
    if (!/\.(ts|tsx)$/.test(file)) return
    const text = readFileSync(file, 'utf8')
    for (const m of text.matchAll(STATIC_IMPORT)) {
      const spec = m[1]!
      // `import { type A, type B } from 'x'` is erased too
      if (/^\s*import\s*\{\s*(type\s+\w+\s*,?\s*)+\}\s*from/.test(m[0])) continue
      if (spec.startsWith('.')) {
        const next = resolveLocal(file, spec)
        if (next) walk(next, [...chain, next.slice(SRC.length + 1)])
      } else if (HEAVY.test(spec)) {
        found.push([...chain, spec].join(' → '))
      }
    }
  }
  walk(resolve(SRC, entry), [entry])
  return found
}

describe('main chunk', () => {
  it('reaches no 3D library from the app shell (they load with the 3D chunk)', () => {
    expect(heavyChains('main.tsx')).toEqual([])
  })
})
