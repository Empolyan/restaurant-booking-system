import { OpenAPIHono, createRoute, z } from '@hono/zod-openapi'
import { sql } from 'drizzle-orm'
import type { Context } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { HTTPException } from 'hono/http-exception'
import { createAuth, type AuthSettings } from './auth/auth.ts'
import { addAuthRoutes, requireStaff, type StaffEnv } from './auth/routes.ts'
import { addBookingRoutes } from './booking/routes.ts'
import { config } from './config.ts'
import { addCronRoutes } from './cron.ts'
import type { Database } from './db/client.ts'
import { ApiError } from './errors.ts'
import { addStaffRoutes } from './staff/routes.ts'
import { visitorOf } from './visitors.ts'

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

function defaultHook(result: { success: true } | { success: false; error: z.ZodError }) {
  if (result.success) return
  // Only the field and the rule: Zod's messages can repeat what was sent.
  const issues = result.error.issues.map(({ path, code }) => ({ path: path.join('.'), code }))
  throw new ApiError('validation_error', { issues })
}

/** Tests pass their own clock. */
export function createApp(
  db: Database,
  authSettings: AuthSettings,
  now = () => Temporal.Now.instant(),
) {
  const app = new OpenAPIHono({ defaultHook }).basePath('/api')

  app.onError((error, c) => {
    const { status, body } = toApiError(error)
    return c.json(body, status)
  })
  app.notFound((c) => c.json({ error: 'not_found' }, 404))

  app.use(async (c, next) => {
    await next()
    c.header('Cache-Control', 'no-store')
  })
  app.use(
    bodyLimit({
      maxSize: config.maxBodyBytes,
      onError: () => {
        throw new ApiError('body_too_large')
      },
    }),
  )

  app.openapi(healthRoute, async (c) => {
    try {
      await db.execute(sql`select 1`)
      return c.json({ status: 'ok' as const }, 200)
    } catch {
      return c.json({ status: 'unavailable' as const }, 503)
    }
  })

  const { origin, secret, cronSecret, limitAttempts } = authSettings
  const limitedVisitor = (c: Context) => (limitAttempts ? visitorOf(c, secret) : undefined)
  addBookingRoutes(app, db, now, limitedVisitor)

  const auth = createAuth(db, authSettings)
  addAuthRoutes(app, auth, authSettings)

  const staffApp = new OpenAPIHono<StaffEnv>({ defaultHook })
  staffApp.use(requireStaff(auth, origin))
  addStaffRoutes(staffApp, db, now, limitedVisitor)
  app.route('/staff', staffApp)

  addCronRoutes(app, db, cronSecret, now)

  app.doc31('/openapi.json', openApiInfo)
  return app
}

function toApiError(error: Error) {
  if (error instanceof ApiError) return error
  if (error instanceof HTTPException) {
    return new ApiError(error.status === 415 ? 'unsupported_media_type' : 'invalid_request')
  }
  // Error details can contain personal data, so they are not logged.
  console.error('Unhandled error')
  return new ApiError('internal_error')
}
