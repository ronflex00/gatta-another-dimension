import { describe, expect, it } from 'vitest'
import { education } from '../../data/portfolio'
import {
  FRANCE, SENEGAL, flagWave, franceFlag, journeyMural, senegalFlag, waxPattern,
} from './senegal'

const boxesOverlap = (a: { x: number; y: number; w: number; h: number }, b: typeof a) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h

describe('flag of Senegal', () => {
  const f = senegalFlag()
  const star = f.star!

  it('uses the colours of the reference drawing (Wikimedia Commons Flag_of_Senegal.svg)', () => {
    expect(SENEGAL).toEqual({ green: '#00853F', yellow: '#FDEF42', red: '#E31B23' })
  })

  it('is 2:3 with three equal vertical bands, green at the hoist, then yellow, then red', () => {
    expect(f.aspect).toBeCloseTo(1.5)
    expect(f.bands.map((b) => b.color)).toEqual([SENEGAL.green, SENEGAL.yellow, SENEGAL.red])
    for (const [i, b] of f.bands.entries()) {
      expect(b.x0).toBeCloseTo(i / 3)
      expect(b.x1 - b.x0).toBeCloseTo(1 / 3)
    }
  })

  it('has one green five-pointed star centred in the yellow band, a point straight up, as tall as a third of the flag', () => {
    expect(star.color).toBe(SENEGAL.green)
    expect(star.points).toHaveLength(10)
    // centre (450, 300) of 900×600; circumradius 100 → 1/6 of the height
    expect(star.cx).toBeCloseTo(0.5)
    expect(star.cy).toBeCloseTo(0.5)
    expect(star.r).toBeCloseTo(1 / 6)
    // first outer point is the top one; points in flag units (x in widths, y in heights, y down)
    const [top] = star.points
    expect(top![0]).toBeCloseTo(0.5)
    expect(top![1]).toBeCloseTo(0.5 - 1 / 6)
    // matches the reference vertices of the 900×600 drawing (rounded to whole units there)
    for (const [rx, ry] of [[450, 201], [509, 382], [355, 270], [545, 270], [391, 382]]) {
      expect(star.points.some(([x, y]) => Math.abs(x * 900 - rx!) < 1.5 && Math.abs(y * 600 - ry!) < 1.5), `${rx},${ry}`).toBe(true)
    }
    // the star stays inside the yellow band
    for (const [x] of star.points) {
      expect(x).toBeGreaterThan(1 / 3)
      expect(x).toBeLessThan(2 / 3)
    }
  })
})

describe('flag of France', () => {
  it('has three equal vertical bands blue, white, red', () => {
    const f = franceFlag()
    expect(f.bands.map((b) => b.color)).toEqual([FRANCE.blue, FRANCE.white, FRANCE.red])
    for (const b of f.bands) expect(b.x1 - b.x0).toBeCloseTo(1 / 3)
  })
})

describe('flag wave', () => {
  it('is pinned at the hoist and stays within its amplitude', () => {
    for (let t = 0; t < 6; t += 0.37) {
      expect(flagWave(0, t)).toBeCloseTo(0)
      for (let u = 0; u <= 1; u += 0.1) expect(Math.abs(flagWave(u, t))).toBeLessThanOrEqual(0.12 + 1e-9)
    }
  })

  it('moves over time at the fly end', () => {
    expect(flagWave(1, 0)).not.toBeCloseTo(flagWave(1, 0.5))
  })
})

describe('wax-inspired pattern', () => {
  it('is generated (no copied motif), repeatable and stays in its tile', () => {
    const a = waxPattern(7)
    expect(waxPattern(7)).toEqual(a)
    expect(JSON.stringify(waxPattern(8))).not.toBe(JSON.stringify(a))
    expect(a.length).toBeGreaterThan(6)
    for (const s of a) for (const [x, y] of s.points) {
      expect(x).toBeGreaterThanOrEqual(0)
      expect(x).toBeLessThanOrEqual(1)
      expect(y).toBeGreaterThanOrEqual(0)
      expect(y).toBeLessThanOrEqual(1)
    }
  })
})

describe('DAKAR → BORDEAUX mural', () => {
  const m = journeyMural(8, 8)

  it('names both ends of the journey and dates them from the portfolio data, still to be confirmed', () => {
    const texts = m.texts.map((t) => t.text)
    expect(texts).toContain('DAKAR')
    expect(texts).toContain('BORDEAUX')
    const senegal = education.find((e) => e.place === 'Sénégal')!
    const bordeaux = education.find((e) => e.place === 'Bordeaux')!
    expect(texts.some((t) => t.includes(senegal.period.replace(/\s/g, '')))).toBe(true)
    expect(texts.some((t) => t.includes(bordeaux.period.replace(/\s/g, '')))).toBe(true)
    expect(texts.filter((t) => t.includes('À CONFIRMER'))).toHaveLength(2)
  })

  it('puts the flag of Senegal on the Dakar side and a smaller French flag on the Bordeaux side', () => {
    const sn = m.flags.find((f) => f.country === 'SN')!
    const fr = m.flags.find((f) => f.country === 'FR')!
    expect(sn.x + sn.w / 2).toBeLessThan(0.5)
    expect(fr.x + fr.w / 2).toBeGreaterThan(0.5)
    expect(fr.w * fr.h).toBeLessThan(sn.w * sn.h)
  })

  it('links both ends with a dotted travel line and a plane on it', () => {
    expect(m.route.length).toBeGreaterThan(8)
    expect(m.route[0]![0]).toBeLessThan(0.4)
    expect(m.route.at(-1)![0]).toBeGreaterThan(0.6)
    expect(m.plane.angle).toBeTypeOf('number')
  })

  it('keeps every text and flag on the wall without overlapping each other', () => {
    const boxes = [...m.texts, ...m.flags]
    for (const b of boxes) {
      expect(b.x).toBeGreaterThanOrEqual(0)
      expect(b.y).toBeGreaterThanOrEqual(0)
      expect(b.x + b.w).toBeLessThanOrEqual(1)
      expect(b.y + b.h).toBeLessThanOrEqual(1)
    }
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
      expect(boxesOverlap(boxes[i]!, boxes[j]!), `${JSON.stringify(boxes[i])} × ${JSON.stringify(boxes[j])}`).toBe(false)
    }
  })
})
