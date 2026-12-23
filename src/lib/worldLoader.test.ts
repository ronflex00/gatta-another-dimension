import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useLoading } from '../store/useLoading'
import { createWorldLoader } from './worldLoader'

beforeEach(() => {
  useLoading.setState(useLoading.getInitialState(), true)
})

/** A response whose body arrives in the given pieces. */
function streamed(pieces: number[]): Response {
  const body = new ReadableStream<Uint8Array>({
    start(c) {
      for (const n of pieces) c.enqueue(new Uint8Array(n))
      c.close()
    },
  })
  return new Response(body, { status: 200 })
}

describe('world loader', () => {
  it('downloads every 3D chunk listed by the build, counting the bytes, then imports the world', async () => {
    const seen: string[] = []
    const fetchFn = vi.fn(async (url: string) => {
      seen.push(url)
      if (url.endsWith('world-chunks.json')) return Response.json([{ file: 'assets/Game-1.js', bytes: 300 }, { file: 'assets/vendor-three-2.js', bytes: 500 }])
      if (url.endsWith('Game-1.js')) return streamed([100, 200])
      return streamed([250, 250])
    })
    const progress: number[] = []
    const unsub = useLoading.subscribe((s) => progress.push(s.downloadsPeak))
    const importGame = vi.fn(async () => {
      // the code is in the cache before the module is imported
      expect(useLoading.getState().downloads['code:assets/vendor-three-2.js']).toEqual({ loaded: 500, total: 500 })
      return { default: () => null }
    })
    const load = createWorldLoader(fetchFn as unknown as typeof fetch, importGame, '/')
    const mod = await load()
    unsub()
    expect(mod.default).toBeTypeOf('function')
    expect(seen).toEqual(['/assets/world-chunks.json', '/assets/Game-1.js', '/assets/vendor-three-2.js'])
    expect(importGame).toHaveBeenCalledTimes(1)
    expect(useLoading.getState().downloadsPeak).toBe(1)
    // it moved by steps, not from 0 straight to 1
    expect(progress.filter((p) => p > 0 && p < 1).length).toBeGreaterThan(1)
  })

  it('downloads the avatar model alongside the code, counted from the start, before the world is imported', async () => {
    const order: string[] = []
    const fetchFn = vi.fn(async (url: string) => {
      order.push(url)
      if (url.endsWith('world-chunks.json')) return Response.json([{ file: 'assets/Game-1.js', bytes: 1000 }])
      if (url.endsWith('.glb')) {
        const r = streamed([400, 600])
        return new Response(r.body, { headers: { 'content-length': '1000' } })
      }
      return streamed([1000])
    })
    const importGame = vi.fn(async () => {
      expect(useLoading.getState().downloads.avatar).toEqual({ loaded: 1000, total: 1000 })
      return { default: () => null }
    })
    await createWorldLoader(fetchFn as unknown as typeof fetch, importGame, '/', [{ id: 'avatar', url: '/models/a.glb' }])()
    expect(order).toContain('/models/a.glb')
    expect(importGame).toHaveBeenCalledTimes(1)
    expect(useLoading.getState().downloadsPeak).toBe(1)
  })

  it('loads once, whoever asks first (hover on the title button, then the click)', async () => {
    const fetchFn = vi.fn(async () => new Response('', { status: 404 }))
    const importGame = vi.fn(async () => ({ default: () => null }))
    const load = createWorldLoader(fetchFn as unknown as typeof fetch, importGame, '/')
    await Promise.all([load(), load()])
    expect(importGame).toHaveBeenCalledTimes(1)
  })

  it('still imports the world without the list (development server), as a single step', async () => {
    const fetchFn = vi.fn(async () => new Response('', { status: 404 }))
    const importGame = vi.fn(async () => ({ default: () => null }))
    await createWorldLoader(fetchFn as unknown as typeof fetch, importGame, '/')()
    expect(importGame).toHaveBeenCalledTimes(1)
    expect(useLoading.getState().downloads['code:world']).toEqual({ loaded: 1, total: 1 })
  })

  it('imports the world even when a chunk download fails (the import fetches it again)', async () => {
    const fetchFn = vi.fn(async (url: string) => {
      if (url.endsWith('world-chunks.json')) return Response.json([{ file: 'assets/Game-1.js', bytes: 300 }])
      throw new TypeError('network')
    })
    const importGame = vi.fn(async () => ({ default: () => null }))
    await createWorldLoader(fetchFn as unknown as typeof fetch, importGame, '/')()
    expect(importGame).toHaveBeenCalledTimes(1)
  })

  it('lets a failed import be tried again', async () => {
    const fetchFn = vi.fn(async () => new Response('', { status: 404 }))
    const importGame = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue({ default: () => null })
    const load = createWorldLoader(fetchFn as unknown as typeof fetch, importGame, '/')
    await expect(load()).rejects.toThrow('offline')
    await expect(load()).resolves.toBeTruthy()
  })

  it('does not wait forever on a stalled model request: the world is imported after the warm-up limit', async () => {
    vi.useFakeTimers()
    try {
      const fetchFn = vi.fn((url: string) => {
        if (url.endsWith('.glb')) return new Promise<Response>(() => {}) // never answers
        if (url.endsWith('world-chunks.json')) return Promise.resolve(Response.json([{ file: 'assets/Game-1.js', bytes: 10 }]))
        return Promise.resolve(streamed([10]))
      })
      const importGame = vi.fn(async () => ({ default: () => null }))
      const done = createWorldLoader(fetchFn as unknown as typeof fetch, importGame, '/', [{ id: 'avatar', url: '/a.glb' }], 20_000)()
      await vi.advanceTimersByTimeAsync(19_000)
      expect(importGame).not.toHaveBeenCalled()
      await vi.advanceTimersByTimeAsync(2_000)
      await expect(done).resolves.toBeTruthy()
      expect(importGame).toHaveBeenCalledTimes(1)
    } finally {
      vi.useRealTimers()
    }
  })

  it('does not count an error page as downloaded code', async () => {
    const fetchFn = vi.fn(async (url: string) => {
      if (url.endsWith('world-chunks.json')) return Response.json([{ file: 'assets/Game-1.js', bytes: 300 }])
      return new Response('not found', { status: 404 })
    })
    const seen: { loaded: number; total: number }[] = []
    const unsub = useLoading.subscribe((s) => { const d = s.downloads['code:assets/Game-1.js']; if (d) seen.push(d) })
    await createWorldLoader(fetchFn as unknown as typeof fetch, async () => ({ default: () => null }), '/')()
    unsub()
    // reported done (the import fetches it again and reports the real error), but never read as code
    expect(seen.some((d) => d.loaded > 0 && d.loaded < d.total)).toBe(false)
  })
})

