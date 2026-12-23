import { existsSync } from 'node:fs'
import { serve } from '@hono/node-server'
import { z } from 'zod'
import { createApp } from './app.ts'
import { connect } from './db/client.ts'

// Not `--env-file`: on Windows, watch mode would then restart on any change in the repository.
const envFile = new URL('../../../.env', import.meta.url)
if (existsSync(envFile)) process.loadEnvFile(envFile)

const env = z
  .object({ DATABASE_URL: z.string().min(1), PORT: z.coerce.number().default(8887) })
  .parse(process.env)

const { db } = connect(env.DATABASE_URL)

serve({ fetch: createApp(db).fetch, port: env.PORT, hostname: '127.0.0.1' }, ({ port }) =>
  console.log(`API ready on http://localhost:${port}/api/health`),
)
