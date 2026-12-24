import { existsSync } from 'node:fs'
import { defineConfig, devices } from '@playwright/test'

const envFile = new URL('../.env', import.meta.url)
if (existsSync(envFile)) process.loadEnvFile(envFile)
const site = `http://localhost:${process.env.WEB_PORT ?? 5273}`

export default defineConfig({
  testDir: './tests',
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: 'list',
  use: { baseURL: site, locale: 'pt-PT', timezoneId: 'Europe/Lisbon' },
  projects: [
    { name: 'setup', testMatch: '*.setup.ts' },
    {
      name: 'mobile',
      dependencies: ['setup'],
      use: { ...devices['Pixel 7'], viewport: { width: 390, height: 844 } },
    },
    {
      name: 'desktop',
      dependencies: ['setup'],
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
    },
  ],
  webServer: {
    // CI tests the site as it was built, with the headers that Vercel sends.
    command: process.env.CI ? 'pnpm preview' : 'pnpm dev',
    cwd: '..',
    url: `${site}/api/health`,
    reuseExistingServer: !process.env.CI,
  },
})
