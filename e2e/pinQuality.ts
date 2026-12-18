import { test } from '@playwright/test'

// The e2e browser renders on the CPU (swiftshader, ~6 fps), so the "auto" quality would drop to
// "low" a few seconds in and recompile the lit materials mid-test. Pin "high" so every spec sees
// one stable scene; the quality switch itself is covered by quality.test.ts and phase5.spec.ts.
// Specs play as a returning visitor: the first-visit controls card would cover part of every capture
// (it has its own spec, controls-help.spec.ts, which passes firstVisit).
export function pinQuality(mode: 'high' | 'low' = 'high', { firstVisit = false } = {}) {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(([m, first]) => {
      localStorage.setItem('gatta.quality.v1', m as string)
      if (!first) localStorage.setItem('gatta.help.seen.v1', '1')
    }, [mode, firstVisit] as const)
  })
}
