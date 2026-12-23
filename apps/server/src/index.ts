import { serve } from '@hono/node-server'
import { z } from 'zod'
import { createApp } from './app.ts'
import { connect } from './db/client.ts'

const env = z
  .object({ DATABASE_URL: z.string().min(1), PORT: z.coerce.number().default(8887) })
  .parse(process.env)

const { db } = connect(env.DATABASE_URL)

serve({ fetch: createApp(db).fetch, port: env.PORT, hostname: '127.0.0.1' }, ({ port }) =>
  console.log(`API ready on http://localhost:${port}/api/health`),
)
