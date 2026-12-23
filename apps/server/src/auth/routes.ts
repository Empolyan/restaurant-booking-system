import { createRoute, z, type OpenAPIHono } from '@hono/zod-openapi'
import type { Context } from 'hono'
import { createMiddleware } from 'hono/factory'
import { userRole } from '../db/schema.ts'
import { ApiError } from '../errors.ts'
import { failure, json, unreadableBody } from '../responses.ts'
import { visitorOf } from '../visitors.ts'
import type { Auth, AuthSettings } from './auth.ts'

const role = z.enum(userRole.enumValues)

export const StaffMember = z
  .object({
    name: z.string(),
    role: role.openapi({ description: '`demo` sees the contacts of real visitors masked' }),
  })
  .openapi('StaffMember')

/** What the routes behind `requireStaff` know. */
export interface StaffEnv {
  Variables: { staff: z.infer<typeof StaffMember> }
}

const Credentials = z
  .strictObject({ email: z.email().max(254), password: z.string().min(1).max(128) })
  .openapi('Credentials')

const Session = z
  .object({
    user: z.object({ name: z.string(), email: z.string(), role }),
    session: z.object({ expiresAt: z.iso.datetime() }),
  })
  .nullable()
  .openapi('Session')

/** The part of better-auth's answer that is passed on. The session token stays in the cookie. */
const SignInAnswer = z.object({ user: StaffMember })

const signedIn = json(StaffMember, 'Signed in. Sets an httpOnly session cookie.')
const invalidOrigin = failure('`invalid_origin`')
const tooManyRequests = failure('`too_many_requests`')

const signInRoute = createRoute({
  method: 'post',
  path: '/auth/sign-in/email',
  summary: 'Sign in with email and password',
  request: { body: { ...json(Credentials, 'The credentials'), required: true } },
  responses: {
    200: signedIn,
    401: failure('`wrong_credentials`'),
    403: invalidOrigin,
    ...unreadableBody,
    422: failure('`validation_error`'),
    429: tooManyRequests,
  },
})

const demoRoute = createRoute({
  method: 'post',
  path: '/staff/demo',
  summary: 'Sign in to the shared demo account',
  responses: {
    200: signedIn,
    403: invalidOrigin,
    429: tooManyRequests,
    503: failure('`demo_unavailable`'),
  },
})

const signOutRoute = createRoute({
  method: 'post',
  path: '/auth/sign-out',
  summary: 'Sign out',
  responses: {
    200: json(z.object({ success: z.boolean() }), 'Signed out, or was not signed in'),
    403: invalidOrigin,
  },
})

const sessionRoute = createRoute({
  method: 'get',
  path: '/auth/get-session',
  summary: 'Get the session, or null',
  responses: { 200: json(Session, 'The session') },
})

/**
 * The only parts of better-auth that can be reached. Its other endpoints, such
 * as changing a password or listing sessions, do not exist for the outside.
 */
export function addAuthRoutes(
  app: OpenAPIHono,
  auth: Auth,
  { origin, secret }: Pick<AuthSettings, 'origin' | 'secret'>,
) {
  /** Hands a request to better-auth, which checks the origin and limits attempts. */
  async function post(c: Context, path: string, body: object) {
    const headers = new Headers(c.req.raw.headers)
    headers.set('Content-Type', 'application/json')
    headers.delete('Content-Length')
    // It stores the address that it counts, so it gets one that only stands for the real one.
    headers.set('X-Forwarded-For', asAddress(visitorOf(c, secret)))
    const url = `${origin}/api/auth${path}`
    const request = new Request(url, { method: 'POST', headers, body: JSON.stringify(body) })

    const response = await auth.handler(request)
    if (response.status === 401) throw new ApiError('wrong_credentials')
    if (response.status === 403) throw new ApiError('invalid_origin')
    // Only the demo sign-in answers this, when there is no demo account.
    if (response.status === 404) throw new ApiError('demo_unavailable')
    if (response.status === 429) throw new ApiError('too_many_requests')
    if (!response.ok) throw new Error('Unexpected answer from better-auth')
    passCookies(c, response.headers)
    return response.json()
  }

  app.openapi(signInRoute, async (c) => {
    const answer = await post(c, '/sign-in/email', c.req.valid('json'))
    return c.json(SignInAnswer.parse(answer).user, 200)
  })

  app.openapi(demoRoute, async (c) => {
    const answer = await post(c, '/sign-in/demo', {})
    return c.json(SignInAnswer.parse(answer).user, 200)
  })

  app.openapi(signOutRoute, async (c) => {
    await post(c, '/sign-out', {})
    return c.json({ success: true }, 200)
  })

  app.openapi(sessionRoute, async (c) => {
    const found = await readSession(c, auth)
    if (!found) return c.json(null, 200)
    const { name, email, role } = found.user
    const expiresAt = found.session.expiresAt.toISOString()
    return c.json({ user: { name, email, role }, session: { expiresAt } }, 200)
  })
}

/** The first half of the hash, written as an IPv6 address. */
const asAddress = (hash: string) => (hash.slice(0, 32).match(/.{4}/g) ?? []).join(':')

/** Lets only signed-in people through, and only changes that come from the site itself. */
export const requireStaff = (auth: Auth, origin: string) =>
  createMiddleware<StaffEnv>(async (c, next) => {
    const session = await readSession(c, auth)
    if (!session) throw new ApiError('not_signed_in')
    // Browsers send the cookie along with requests that another site starts.
    if (!['GET', 'HEAD'].includes(c.req.method) && c.req.header('Origin') !== origin) {
      throw new ApiError('invalid_origin')
    }
    c.set('staff', { name: session.user.name, role: session.user.role })
    await next()
  })

async function readSession(c: Context, auth: Auth) {
  const { headers, response } = await auth.api.getSession({
    headers: c.req.raw.headers,
    returnHeaders: true,
  })
  // A session in use is renewed from time to time, and so is its cookie.
  passCookies(c, headers)
  return response
}

function passCookies(c: Context, headers: Headers) {
  for (const cookie of headers.getSetCookie()) c.header('Set-Cookie', cookie, { append: true })
}
