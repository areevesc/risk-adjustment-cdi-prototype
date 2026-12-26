import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: './e2e',
  timeout: 35000,
  workers: 1,
  reporter: 'line',
  use: {
    baseURL: process.env.ASTER_TEST_URL || 'https://aster.test/risk-adjustment-cdi-prototype/',
    viewport: { width: 1440, height: 960 },
    launchOptions: process.env.ASTER_CHROMIUM ? { executablePath: process.env.ASTER_CHROMIUM } : undefined,
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  expect: { timeout: 9000 },
})
