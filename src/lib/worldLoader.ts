import type { ComponentType } from 'react'
import { AVATAR } from '../game/avatar/characterConfig'
import { useLoading } from '../store/useLoading'

/** Written by the build (vite.config.ts, `worldChunks`): the 3D world's code files and their sizes. */
export const WORLD_CHUNKS = 'assets/world-chunks.json'

type WorldModule = { default: ComponentType }
interface Chunk {
  file: string
  bytes: number
}
/** A file the world loads itself (the avatar model), fetched here alongside the code to warm the cache. */
export interface Prefetch {
  id: string
  url: string
}

/** Reads a response to the end, reporting the bytes received as `id`. An error page is not the file. */
async function receive(res: Response, id: string, total: number) {
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  const report = useLoading.getState().report
  report(id, 0, total)
  if (!res.body) {
    await res.arrayBuffer()
    report(id, total, total)
    return
  }
  const reader = res.body.getReader()
  let loaded = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    loaded += value.byteLength
    report(id, Math.min(loaded, total), total)
  }
  report(id, total, total)
}

/**
 * Loads the 3D world with a measured progress: the build lists the world's code files, which are downloaded
 * here first (the bar follows the bytes as they arrive), then imported from the browser cache. Without the
 * list (development server) the import is a single step. Loads once; a failed import can be retried.
 */
/** The prefetch only warms the cache: past this wait (ms) a stalled request no longer holds the import back. */
export const WARM_LIMIT = 20_000

export function createWorldLoader(fetchFn: typeof fetch, importGame: () => Promise<WorldModule>, base: string, prefetch: readonly Prefetch[] = [], warmLimit = WARM_LIMIT) {
  let pending: Promise<WorldModule> | null = null
  const warm = (p: Prefetch) => fetchFn(p.url)
    .then((res) => receive(res, p.id, Number(res.headers.get('content-length')) || 0))
    // the world loads it again and reports its own failure
    .catch(() => undefined)
  const run = async () => {
    // the files the world asks for first are downloaded with the code, and finished before it starts, so
    // that its own request reads them from the cache instead of downloading them a second time
    const warming = Promise.race([
      Promise.all(prefetch.map(warm)),
      new Promise<void>((resolve) => setTimeout(resolve, warmLimit)),
    ])
    let chunks: Chunk[] | null = null
    try {
      const res = await fetchFn(base + WORLD_CHUNKS)
      if (res.ok) chunks = (await res.json()) as Chunk[]
    } catch {
      chunks = null
    }
    if (chunks?.length) {
      // a file that cannot be read here is fetched again by the import, which reports the real error
      await Promise.all(chunks.map(async (c) => {
        try {
          await receive(await fetchFn(base + c.file), `code:${c.file}`, c.bytes)
        } catch {
          useLoading.getState().report(`code:${c.file}`, c.bytes, c.bytes)
        }
      }))
      await warming
      return importGame()
    }
    useLoading.getState().report('code:world', 0, 1)
    await warming
    const mod = await importGame()
    useLoading.getState().report('code:world', 1, 1)
    return mod
  }
  return () => {
    pending ??= run().catch((e: unknown) => {
      pending = null
      throw e
    })
    return pending
  }
}

/** The app's loader for `./game/Game` (the title screen starts it on hover, the click waits for it). */
export const loadWorld = createWorldLoader(
  (...args) => fetch(...args),
  () => import('../game/Game'),
  import.meta.env.BASE_URL,
  [{ id: 'avatar', url: AVATAR.url }],
)
