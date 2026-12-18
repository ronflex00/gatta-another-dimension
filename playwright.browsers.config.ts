import { defineConfig, devices } from '@playwright/test'

/**
 * Cross-browser smoke run (npm run test:browsers): the installed Google Chrome and Playwright's Firefox,
 * on the production build. Edge is Chromium too, but it is not installed on the dev machine: check it by hand.
 * Both render WebGL on the CPU here, so one worker and generous timeouts.
 */
export default defineConfig({
  testDir: './e2e-browsers',
  timeout: 300_000,
  workers: 1,
  use: { baseURL: 'http://localhost:4173', viewport: { width: 1440, height: 900 } },
  projects: [
    {
      name: 'chrome',
      use: { ...devices['Desktop Chrome'], channel: 'chrome', viewport: { width: 1440, height: 900 },
        launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] } },
    },
    { name: 'firefox', use: { ...devices['Desktop Firefox'], viewport: { width: 1440, height: 900 } } },
  ],
  webServer: {
    command: 'npm run build && npm run preview',
    url: 'http://localhost:4173',
    reuseExistingServer: true,
    timeout: 180_000,
  },
})
