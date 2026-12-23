import { existsSync } from 'node:fs'
import { serve } from '@hono/node-server'
import { createApp } from './app.ts'
import { connect } from './db/client.ts'
import { readEnv } from './env.ts'

// Not `--env-file`: on Windows, watch mode would then restart on any change in the repository.
const envFile = new URL('../../../.env', import.meta.url)
if (existsSync(envFile)) process.loadEnvFile(envFile)

const env = readEnv(process.env)
const { db } = connect(env.databaseUrl)

serve(
  { fetch: createApp(db, env.auth).fetch, port: env.port, hostname: '127.0.0.1' },
  ({ port }) => console.log(`API ready on http://localhost:${port}/api/health`),
)
