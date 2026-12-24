import { existsSync, readFileSync } from 'node:fs'
import { lingui } from '@lingui/vite-plugin'
import tailwindcss from '@tailwindcss/vite'
import { tanstackRouter } from '@tanstack/router-plugin/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// The API reads the same file, so both agree on the ports.
const envFile = new URL('../../.env', import.meta.url)
if (existsSync(envFile)) process.loadEnvFile(envFile)
const { WEB_PORT = '5273', PORT = '8887' } = process.env

const address = {
  port: Number(WEB_PORT),
  strictPort: true,
  proxy: { '/api': `http://127.0.0.1:${PORT}` },
}

/** What Vercel sends with every page, so that the tests of the built site notice what it blocks. */
function securityHeaders() {
  const file = readFileSync(new URL('../../vercel.json', import.meta.url), 'utf8')
  const { headers } = JSON.parse(file) as {
    headers: { source: string; headers: { key: string; value: string }[] }[]
  }
  const everywhere = headers.find(({ source }) => source === '/(.*)')
  return Object.fromEntries(everywhere?.headers.map(({ key, value }) => [key, value]) ?? [])
}

export default defineConfig({
  plugins: [
    tanstackRouter({ target: 'react', autoCodeSplitting: true }),
    react(),
    lingui({ macroTransform: true, failOnMissing: true, failOnCompileError: true }),
    tailwindcss(),
  ],
  server: address,
  preview: { ...address, headers: securityHeaders() },
})
