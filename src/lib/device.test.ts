import { describe, expect, it } from 'vitest'
import { needsFallback, wantsRecruiterMode } from './device'

const desktop = { search: '', coarsePointer: false, minSide: 900, webgl2: true }

describe('needsFallback', () => {
  it('keeps the 3D experience on a desktop with WebGL2', () => {
    expect(needsFallback(desktop)).toBe(false)
  })

  it('falls back on a phone (coarse pointer, small screen)', () => {
    expect(needsFallback({ ...desktop, coarsePointer: true, minSide: 390 })).toBe(true)
  })

  it('keeps 3D on a large touch screen', () => {
    expect(needsFallback({ ...desktop, coarsePointer: true, minSide: 1000 })).toBe(false)
  })

  it('falls back without WebGL2', () => {
    expect(needsFallback({ ...desktop, webgl2: false })).toBe(true)
  })

  it('?force3d overrides the phone check for testing', () => {
    expect(needsFallback({ search: '?force3d', coarsePointer: true, minSide: 390, webgl2: true })).toBe(false)
  })
})

describe('wantsRecruiterMode', () => {
  it('opens recruiter mode from ?mode=recruteur', () => {
    expect(wantsRecruiterMode('?mode=recruteur')).toBe(true)
    expect(wantsRecruiterMode('?mode=autre')).toBe(false)
  })
})
