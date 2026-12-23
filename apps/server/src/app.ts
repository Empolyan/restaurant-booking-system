import { OpenAPIHono, createRoute, z } from '@hono/zod-openapi'
import { sql } from 'drizzle-orm'
import type { Database } from './db/client.ts'

const Health = z
  .object({ status: z.enum(['ok', 'unavailable']) })
  .openapi('Health')

const healthRoute = createRoute({
  method: 'get',
  path: '/health',
  summary: 'Check that the API can reach the database',
  responses: {
    200: { description: 'Ready', content: { 'application/json': { schema: Health } } },
    503: {
      description: 'Database unavailable',
      content: { 'application/json': { schema: Health } },
    },
  },
})

export const openApiInfo = {
  openapi: '3.1.0',
  info: { title: 'Restaurant booking API', version: '0.1.0' },
}

export function createApp(db: Database) {
  const app = new OpenAPIHono().basePath('/api')

  app.onError((_error, c) => {
    // Error details can contain personal data, so they are not logged.
    console.error('Unhandled error')
    return c.json({ error: 'internal_error' }, 500)
  })
  app.notFound((c) => c.json({ error: 'not_found' }, 404))

  app.openapi(healthRoute, async (c) => {
    try {
      await db.execute(sql`select 1`)
      return c.json({ status: 'ok' as const }, 200)
    } catch {
      return c.json({ status: 'unavailable' as const }, 503)
    }
  })

  app.doc31('/openapi.json', openApiInfo)
  return app
}
