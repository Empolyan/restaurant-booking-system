import { createHash, timingSafeEqual } from 'node:crypto'
import type { OpenAPIHono } from '@hono/zod-openapi'
import { wake, type Database } from './db/client.ts'
import { resetDemo } from './demo.ts'

/**
 * Vercel calls this once a day, sometimes twice. It is a plain route, so that it
 * stays out of the API document. The code is public, so there is no point in hiding
 * the route from others, and a wrong secret is easier to find with a 401.
 */
export function addCronRoutes(
  app: OpenAPIHono,
  db: Database,
  cronSecret: string,
  now: () => Temporal.Instant,
) {
  app.get('/cron/reset', async (c) => {
    if (!isSame(c.req.header('Authorization') ?? '', `Bearer ${cronSecret}`)) {
      return c.body(null, 401)
    }
    await wake(db)
    return c.json({ bookings: await resetDemo(db, now(), { visitorsToo: true }) })
  })
}

/** Takes as long for a nearly right guess as for any other. Hashes have the same length. */
function isSame(given: string, expected: string) {
  const hash = (text: string) => createHash('sha256').update(text).digest()
  return timingSafeEqual(hash(given), hash(expected))
}
