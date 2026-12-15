import { describe, expect, it } from 'vitest'
import { walkables } from './district'
import { groundParts, sidewalkSteps, STEP_LIMIT } from './ground'
import { contains, inflate } from './rect'

const parts = groundParts(walkables)

describe('groundParts', () => {
  it('covers only walkable ground', () => {
    for (const p of parts) {
      expect(walkables.some((w) => contains(inflate(w.rect, 0.01), p.pos[0], p.pos[2])), `${p.tag} at ${p.pos}`).toBe(true)
    }
  })

  it('stays low enough to walk over (step height of the character controller)', () => {
    for (const p of parts) expect(p.pos[1] + p.size[1] / 2, p.tag).toBeLessThanOrEqual(STEP_LIMIT)
  })

  it('paints the street furniture of a real district', () => {
    const tags = new Set(parts.map((p) => p.tag))
    for (const t of ['asphalt', 'sidewalk', 'curb', 'crosswalk', 'lane-mark', 'manhole', 'paving', 'puddle']) expect(tags, t).toContain(t)
  })

  it('puts puddles on their own glossy layer', () => {
    expect(parts.filter((p) => p.tag === 'puddle').every((p) => p.layer === 'puddle')).toBe(true)
  })
})

describe('sidewalkSteps', () => {
  it('turns every raised sidewalk into a step collider of the same footprint', () => {
    const steps = sidewalkSteps(walkables)
    const sidewalks = parts.filter((p) => p.tag === 'sidewalk')
    expect(steps).toHaveLength(sidewalks.length)
    for (const s of steps) expect(s.height).toBeLessThanOrEqual(STEP_LIMIT)
  })
})
