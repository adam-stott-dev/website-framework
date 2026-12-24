import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end tests. By default they test the built site (run pnpm build first)
 * from a copy of its Lambda package. Set E2E_BASE_URL to test a deployed environment, e.g.
 *   E2E_BASE_URL=https://staging.example.com pnpm test:e2e
 */
const baseURL = process.env.E2E_BASE_URL ?? 'http://localhost:4321';

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL,
    trace: 'retain-on-failure',
    // Point at an already installed Chromium instead of Playwright's download, if needed.
    launchOptions: process.env.PLAYWRIGHT_CHROMIUM_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH } : {},
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: 'node scripts/serve-package.mjs',
        url: 'http://localhost:4321',
        reuseExistingServer: !process.env.CI,
      },
});
