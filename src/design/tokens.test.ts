import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { colors, contrast, fonts, motion, radii, shadows, space, textPairs, type } from './tokens'

const css = readFileSync(resolve(process.cwd(), 'src/styles.css'), 'utf8')
const kebab = (k: string) => k.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)
const cssVar = (name: string) => css.match(new RegExp(`--${name}:\\s*([^;]+);`))?.[1]?.trim()

describe('design tokens', () => {
  it('mirrors every token in the CSS variables', () => {
    for (const [k, v] of Object.entries(colors)) expect(cssVar(`color-${kebab(k)}`)?.toUpperCase(), k).toBe(v.toUpperCase())
    for (const [k, v] of Object.entries(fonts)) expect(cssVar(`font-${k}`), k).toBe(v)
    for (const [k, v] of Object.entries(type)) expect(cssVar(`text-${k}`), k).toBe(v)
    for (const [k, v] of Object.entries(space)) expect(cssVar(`space-${k}`), k).toBe(v)
    for (const [k, v] of Object.entries(radii)) expect(cssVar(`radius-${k}`), k).toBe(v)
    for (const [k] of Object.entries(shadows)) expect(cssVar(`shadow-${kebab(k)}`), k).toBeDefined()
    for (const k of ['nav', 'wipe', 'piece', 'fade'] as const) expect(cssVar(`dur-${k}`), k).toBe(`${Math.round(motion[k] * 1000)}ms`)
  })

  it('reaches WCAG AA on every text/background pair the UI uses', () => {
    for (const p of textPairs) {
      expect(contrast(colors[p.fg], colors[p.bg]), `${p.fg} on ${p.bg} (${p.use})`).toBeGreaterThanOrEqual(p.min)
    }
  })

  it('computes the WCAG ratio (black on white = 21)', () => {
    expect(contrast('#000000', '#FFFFFF')).toBeCloseTo(21, 5)
    expect(contrast('#777777', '#777777')).toBeCloseTo(1, 5)
  })

  it('keeps the motion budgets of the brief: nav ≤ 180 ms, screen ≤ 450 ms, back shorter', () => {
    expect(motion.nav).toBeLessThanOrEqual(motion.budgetNav)
    expect(motion.budgetNav).toBeLessThanOrEqual(0.18)
    expect(motion.budgetScreen).toBeLessThanOrEqual(0.45)
    expect(motion.wipeBack).toBeLessThan(motion.wipe)
  })
})
