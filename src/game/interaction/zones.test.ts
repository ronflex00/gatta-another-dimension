import { describe, expect, it } from 'vitest'
import { nearestZone, type Zone } from './zones'

const zones: Zone[] = [
  { id: 'projects', x: 0, z: 10 },
  { id: 'skills', x: 3, z: 10 },
]

describe('nearestZone', () => {
  it('returns the zone the player stands next to', () => {
    expect(nearestZone(0.5, 9, zones, 2)).toBe('projects')
  })

  it('returns null when nothing is in reach', () => {
    expect(nearestZone(0, 0, zones, 2)).toBeNull()
  })

  it('picks the closest of two zones in reach', () => {
    expect(nearestZone(2.2, 10, zones, 3)).toBe('skills')
  })
})
