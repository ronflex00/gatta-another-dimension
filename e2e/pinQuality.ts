import { test } from '@playwright/test'

// The e2e browser renders on the CPU (swiftshader, ~6 fps), so the "auto" quality would drop to
// "low" a few seconds in and recompile the lit materials mid-test. Pin "high" so every spec sees
// one stable scene; the quality switch itself is covered by quality.test.ts and phase5.spec.ts.
export function pinQuality(mode: 'high' | 'low' = 'high') {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript((m) => localStorage.setItem('gatta.quality.v1', m), mode)
  })
}
