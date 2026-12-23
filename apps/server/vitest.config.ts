import { existsSync } from 'node:fs'
import { defineConfig } from 'vitest/config'

const envFile = new URL('../../.env', import.meta.url)
if (existsSync(envFile)) process.loadEnvFile(envFile)

export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    globalSetup: 'test/global-setup.ts',
    // All files share one test database.
    fileParallelism: false,
    // Only to stop a test that hangs. Dozens of simultaneous requests can take
    // longer than the default 5 seconds when the machine is busy.
    testTimeout: 30_000,
  },
})
