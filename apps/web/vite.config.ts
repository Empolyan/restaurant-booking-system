import { existsSync } from 'node:fs'
import { lingui } from '@lingui/vite-plugin'
import tailwindcss from '@tailwindcss/vite'
import { tanstackRouter } from '@tanstack/router-plugin/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// The API reads the same file, so both agree on the ports.
const envFile = new URL('../../.env', import.meta.url)
if (existsSync(envFile)) process.loadEnvFile(envFile)
const { WEB_PORT = '5273', PORT = '8887' } = process.env

export default defineConfig({
  plugins: [
    tanstackRouter({ target: 'react', autoCodeSplitting: true }),
    react(),
    lingui({ macroTransform: true, failOnMissing: true, failOnCompileError: true }),
    tailwindcss(),
  ],
  server: {
    port: Number(WEB_PORT),
    strictPort: true,
    proxy: { '/api': `http://127.0.0.1:${PORT}` },
  },
})
