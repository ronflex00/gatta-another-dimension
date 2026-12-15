import { describe, expect, it } from 'vitest'
import { allBlockers } from './blockers'
import { COURT_AREA } from './courtLot'
import {
  BALL, BALL_RACK, COURT, FLOODLIGHTS, HOOP, KEY, THREE_PT, ballSeamDistance, courtBlockers, courtLines, courtSurfaceParts,
  hoopParts, netKick, netSway,
} from './court'
import { CAPSULE_RADIUS, COURT_GATE, SPAWN_XZ, zones } from './district'
import { npcBlockers } from './life'
import { floodFill } from './navgrid'
import { props, propFootprint } from './props'
import { contains, inflate, overlaps } from './rect'

const WORLD = { x0: -80, z0: -120, x1: 80, z1: 50 }

describe('GATTA STREETBALL half-court: dimensions (FIBA)', () => {
  it('is a 15 m wide, 14 m deep half-court inside the fence, opening towards the gate', () => {
    expect(COURT.x1 - COURT.x0).toBeCloseTo(15)
    expect(COURT.mid - COURT.baseline).toBeCloseTo(14)
    expect(COURT.x0).toBeGreaterThan(COURT_AREA.x0 + 1)
    expect(COURT.x1).toBeLessThan(COURT_AREA.x1 - 1)
    expect(COURT.baseline).toBeGreaterThan(COURT_AREA.z0 + 1.5) // room for the hoop's pole
    expect(COURT.mid).toBeLessThanOrEqual(COURT_AREA.z1)
  })

  it('puts the rim 3.05 m up, 0.45 m across, 1.575 m in front of the baseline; the board 1.2 m in', () => {
    expect(HOOP.rimY).toBeCloseTo(3.05)
    expect(HOOP.rimR * 2).toBeCloseTo(0.45)
    expect(HOOP.z - COURT.baseline).toBeCloseTo(1.575)
    expect(HOOP.board.z - COURT.baseline).toBeCloseTo(1.2)
    expect(HOOP.board.w).toBeCloseTo(1.8)
    expect(HOOP.board.h).toBeCloseTo(1.05)
    // the rim hangs in front of the board, its back edge 0.15 m off it
    expect(HOOP.z - HOOP.rimR - HOOP.board.z).toBeCloseTo(0.15)
  })

  it('draws a 4.9 m key with the free-throw line 5.8 m from the baseline', () => {
    expect(KEY.w).toBeCloseTo(4.9)
    expect(KEY.ftZ - COURT.baseline).toBeCloseTo(5.8)
  })

  it('draws the 3-point line: 6.75 m arc from the rim, straight 0.9 m in from each sideline, all joined', () => {
    expect(THREE_PT.r).toBeCloseTo(6.75)
    expect(COURT.x1 - THREE_PT.cornerX).toBeCloseTo(0.9)
    const arc = courtLines().filter((l) => l.kind === 'three-arc')
    expect(arc.length).toBeGreaterThan(20)
    for (const s of arc) for (const [x, z] of [[s.x0, s.z0], [s.x1, s.z1]] as const) {
      expect(Math.hypot(x - HOOP.x, z - HOOP.z)).toBeCloseTo(6.75, 3)
    }
    const corners = courtLines().filter((l) => l.kind === 'three-corner')
    expect(corners).toHaveLength(2)
    for (const c of corners) {
      expect(Math.abs(c.x0)).toBeCloseTo(THREE_PT.cornerX)
      // each corner straight ends exactly where the arc starts
      const end = c.z0 === COURT.baseline ? [c.x1, c.z1] : [c.x0, c.z0]
      expect(arc.some((a) => Math.hypot(a.x0 - end[0]!, a.z0 - end[1]!) < 1e-6 || Math.hypot(a.x1 - end[0]!, a.z1 - end[1]!) < 1e-6)).toBe(true)
    }
  })

  it('keeps every line on the court surface', () => {
    for (const l of courtLines()) for (const [x, z] of [[l.x0, l.z0], [l.x1, l.z1]] as const) {
      expect(x, l.kind).toBeGreaterThanOrEqual(COURT.x0 - 1e-6)
      expect(x, l.kind).toBeLessThanOrEqual(COURT.x1 + 1e-6)
      expect(z, l.kind).toBeGreaterThanOrEqual(COURT.baseline - 1e-6)
      expect(z, l.kind).toBeLessThanOrEqual(COURT.mid + 1e-6)
    }
  })

  it('paints crisp lines: thin, flat, above the surface and above the paint', () => {
    const parts = courtSurfaceParts()
    const top = (tag: string) => Math.max(...parts.filter((p) => p.tag === tag).map((p) => p.pos[1] + p.size[1] / 2))
    expect(top('court-line')).toBeGreaterThan(top('court-paint'))
    expect(top('court-paint')).toBeGreaterThan(top('court-floor'))
    for (const p of parts.filter((x) => x.tag === 'court-line')) expect(Math.min(p.size[0], p.size[2])).toBeLessThanOrEqual(0.06)
  })
})

describe('hoop, ball and floodlights', () => {
  it('stands the hoop behind the baseline, inside the fence', () => {
    const pole = hoopParts().find((p) => p.tag === 'hoop-pole')!
    expect(pole.pos[2]).toBeLessThan(COURT.baseline)
    expect(pole.pos[2]).toBeGreaterThan(COURT_AREA.z0)
    const board = hoopParts().find((p) => p.tag === 'backboard')!
    expect(board.pos[1] - board.size[1] / 2).toBeCloseTo(HOOP.board.bottom)
  })

  it('has a 0.24 m ball resting on its rack, with an E point in front facing the hoop', () => {
    expect(BALL.r * 2).toBeCloseTo(0.24)
    expect(BALL.rest[1]).toBeCloseTo(BALL_RACK.top + BALL.r)
    const z = zones.find((x) => x.id === 'ball')!
    expect(z).toBeDefined()
    expect(Math.hypot(z.x - BALL.rest[0], z.z - BALL.rest[2])).toBeLessThan(1.6)
    expect(z.z).toBeGreaterThan(BALL.rest[2]) // stands on the gate side, looking at the hoop
  })

  it('puts black seams on the ball: two great circles and two curved seams, panels in between', () => {
    expect(ballSeamDistance([0, 0, 1])).toBeCloseTo(0) // equator
    expect(ballSeamDistance([0, 1, 0])).toBeCloseTo(0) // meridian through the poles
    expect(ballSeamDistance([Math.cos(0.96), Math.sin(0.96), 0])).toBeCloseTo(0, 2) // on a curved seam
    const panel = [0.35, 0.6, 0.72].map((v) => v / Math.hypot(0.35, 0.6, 0.72)) as [number, number, number]
    expect(ballSeamDistance(panel)).toBeGreaterThan(0.1)
  })

  it('lets the player walk from the spawn to the ball and keeps the rack and benches off the lines of play', () => {
    const solid = [...allBlockers(), ...npcBlockers()].map((r) => inflate(r, CAPSULE_RADIUS))
    const fill = floodFill(SPAWN_XZ, WORLD, 0.25, (x, z) => solid.some((r) => contains(r, x, z)))
    expect(fill.reaches(COURT_GATE.x, COURT_GATE.z)).toBe(true)
    const z = zones.find((x) => x.id === 'ball')!
    expect(fill.reaches(z.x, z.z)).toBe(true)
    // under the hoop and at the free-throw line the floor is free
    expect(fill.reaches(0, KEY.ftZ)).toBe(true)
    expect(fill.reaches(2, HOOP.z + 0.5)).toBe(true)
    for (const r of courtBlockers()) expect(allBlockers()).toContainEqual(r)
    for (const b of props.filter((p) => p.kind === 'bench' && p.z < -64)) {
      const f = propFootprint(b)
      expect(f.x0 >= COURT.x1 || f.x1 <= COURT.x0, 'bench beside the court').toBe(true)
      for (const r of courtBlockers()) expect(overlaps(f, r)).toBe(false)
    }
    expect(props.filter((p) => p.kind === 'bench' && p.z < -64).length).toBeGreaterThanOrEqual(2)
  })

  it('aims four floodlights at the court from the mast heads', () => {
    expect(FLOODLIGHTS).toHaveLength(4)
    const cx = (COURT.x0 + COURT.x1) / 2
    const cz = (COURT.baseline + COURT.mid) / 2
    for (const f of FLOODLIGHTS) {
      expect(f.pos[1]).toBeGreaterThan(10)
      expect(Math.hypot(f.target[0] - cx, f.target[2] - cz)).toBeLessThan(4)
      expect(f.intensity).toBeGreaterThan(0)
    }
  })

  it('sways the net from the rim down, never more than its amplitude', () => {
    for (let t = 0; t < 5; t += 0.3) {
      expect(netSway(0, t, 0.05)).toBeCloseTo(0)
      for (let d = 0; d <= 1; d += 0.25) expect(Math.abs(netSway(d, t, 0.05))).toBeLessThanOrEqual(0.05 + 1e-9)
    }
  })
})

describe('net reaction to a basket', () => {
  it('is still before the kick, jumps right after, and settles within ~1.5 s', () => {
    expect(netKick(-1)).toBe(0)
    expect(netKick(Infinity)).toBe(0)
    expect(netKick(0.05)).toBeGreaterThan(0.6)
    expect(netKick(1.5)).toBeLessThan(0.02)
    expect(netKick(0.05)).toBeGreaterThan(netKick(0.5))
  })
})
