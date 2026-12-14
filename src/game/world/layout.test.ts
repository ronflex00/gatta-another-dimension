import { describe, expect, it } from 'vitest'
import { sections } from '../../data/portfolio'
import { INTERACT_RADIUS, nearestZone } from '../interaction/zones'
import { landmarks, zones } from './layout'

describe('placeholder layout', () => {
  it('has one landmark and one interaction zone per section', () => {
    expect(new Set(landmarks.map((l) => l.id))).toEqual(new Set(sections.map((s) => s.id)))
    expect(zones).toHaveLength(sections.length)
  })

  it('puts each zone outside its landmark collider (reachable by the 0.3 m capsule)', () => {
    for (const z of zones) {
      const l = landmarks.find((m) => m.id === z.id)!
      expect(Math.hypot(z.x - l.x, z.z - l.z)).toBeGreaterThan(0.7 + 0.3)
    }
  })

  it('never overlaps two prompts', () => {
    for (const a of zones) for (const b of zones) {
      if (a !== b) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(INTERACT_RADIUS * 2)
    }
  })

  it('leaves the spawn point (0, 4) free of prompts', () => {
    expect(nearestZone(0, 4, zones)).toBeNull()
  })
})
