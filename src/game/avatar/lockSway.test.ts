import { MeshBasicMaterial } from 'three'
import { describe, expect, it } from 'vitest'
import { LOCK_SWAY, createLockUniforms, patchLockSway, swayTarget } from './lockSway'

describe('swayTarget', () => {
  it('is zero when the character stands still', () => {
    const t = swayTarget({ x: 0, z: 0 })
    expect(t.x).toBe(0)
    expect(t.z).toBe(0)
  })

  it('trails behind the motion (opposite to the local velocity)', () => {
    const t = swayTarget({ x: 0, z: 2 })
    expect(t.z).toBeLessThan(0)
    expect(t.x).toBeCloseTo(0)
  })

  it('is bounded so the locks never fly off at high speed', () => {
    const t = swayTarget({ x: 0, z: 50 })
    expect(Math.hypot(t.x, t.z)).toBeCloseTo(LOCK_SWAY.maxLag)
  })
})

describe('patchLockSway', () => {
  const fakeShader = () => ({
    vertexShader: '#include <common>\nvoid main() {\n#include <begin_vertex>\n}',
    fragmentShader: '',
    uniforms: {} as Record<string, unknown>,
  })

  it('displaces vertices by the lock attributes, weighted toward the tips', () => {
    const m = new MeshBasicMaterial()
    const u = createLockUniforms()
    patchLockSway(m, u)
    const shader = fakeShader()
    m.onBeforeCompile(shader as never, null as never)
    expect(shader.vertexShader).toContain('attribute float _lockt;')
    expect(shader.vertexShader).toContain('attribute float _lockphase;')
    expect(shader.vertexShader.indexOf('transformed +=')).toBeGreaterThan(shader.vertexShader.indexOf('#include <begin_vertex>'))
    expect(shader.uniforms.uLockLag).toBe(u.uLockLag)
    expect(shader.uniforms.uLockTime).toBe(u.uLockTime)
  })

  it('keeps an earlier patch (the outline push) and gets its own program cache key', () => {
    const m = new MeshBasicMaterial()
    m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n// outline') }
    patchLockSway(m, createLockUniforms())
    const shader = fakeShader()
    m.onBeforeCompile(shader as never, null as never)
    expect(shader.vertexShader).toContain('// outline')
    expect(shader.vertexShader).toContain('_lockt')
    expect(m.customProgramCacheKey()).toContain('locksway')
  })
  it('is idempotent: a second patch (StrictMode double setup) keeps the first uniforms', () => {
    const m = new MeshBasicMaterial()
    const first = patchLockSway(m, createLockUniforms())
    const second = patchLockSway(m, createLockUniforms())
    expect(second).toBe(first)
    const shader = fakeShader()
    m.onBeforeCompile(shader as never, null as never)
    expect(shader.vertexShader.match(/attribute float _lockt;/g)).toHaveLength(1)
  })
})
