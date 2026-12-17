import { describe, expect, it } from 'vitest'
import { AVATAR } from './characterConfig'
import { firstLoadable } from './avatarSource'

describe('firstLoadable', () => {
  it('loads the first url when it works', async () => {
    const tried: string[] = []
    const got = await firstLoadable(['/a.glb', '/b.glb'], async (u) => (tried.push(u), u.toUpperCase()))
    expect(got).toBe('/A.GLB')
    expect(tried).toEqual(['/a.glb'])
  })

  it('falls back to the next url when one fails', async () => {
    const tried: string[] = []
    const got = await firstLoadable(['/a.glb', '/b.glb'], async (u) => {
      tried.push(u)
      if (u === '/a.glb') throw new Error('404')
      return u
    })
    expect(got).toBe('/b.glb')
    expect(tried).toEqual(['/a.glb', '/b.glb'])
  })

  it('rejects when every url fails (the procedural avatar takes over)', async () => {
    await expect(firstLoadable(['/a.glb', '/b.glb'], async () => { throw new Error('404') })).rejects.toThrow('404')
  })

  it('tries the new avatar first, then the previous one', () => {
    expect(AVATAR.urls[0]).toBe(AVATAR.url)
    expect(AVATAR.urls[1]).toBe('/models/gatta-avatar-legacy.glb')
  })
})
