import { desc, eq, sql } from 'drizzle-orm'
import { beforeEach, describe, expect, onTestFinished, test, vi } from 'vitest'
import { createApp } from '../src/app.ts'
import { demoEmail, saveDemoAccount, saveStaffAccount } from '../src/auth/accounts.ts'
import { createAuth } from '../src/auth/auth.ts'
import { rateLimits, sessions, users } from '../src/db/schema.ts'
import { readEnv } from '../src/env.ts'
import { authSettings, client, cookieOf, setupApp, signIn, staffAccount } from './helpers.ts'

const { db, app, call } = setupApp()
const { origin } = authSettings
const { email, password } = staffAccount

beforeEach(async () => {
  await db.delete(sessions)
  await db.delete(rateLimits)
})

const send = async (path: string, headers: Record<string, string> = {}, body?: object, on = app) =>
  on.request(`/api${path}`, {
    method: 'POST',
    headers: { ...(body && { 'Content-Type': 'application/json' }), ...headers },
    body: body && JSON.stringify(body),
  })
const logIn = (headers = {}, credentials: object = { email, password }, on = app) =>
  send('/auth/sign-in/email', { Origin: origin, ...headers }, credentials, on)
const enterDemo = (headers = {}) => send('/staff/demo', { Origin: origin, ...headers })
const errorOf = async (response: Response) => [
  response.status,
  ((await response.json()) as { error: string }).error,
]

describe('sign-in', () => {
  test('sets a cookie that scripts cannot read and shows no token', async () => {
    const response = await logIn()
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ name: 'Sofia Example', role: 'staff' })

    const cookies = response.headers.getSetCookie()
    expect(cookies).toHaveLength(1)
    expect(cookies[0]).toMatch(/^better-auth\.session_token=.+; Path=\/; HttpOnly; SameSite=Lax$/)
    const { call } = client(app, { Cookie: cookieOf(response) })
    expect((await call('GET', '/staff/me')).body).toEqual({ name: 'Sofia Example', role: 'staff' })
  })

  test('sends the cookie only over https when the site uses it', async () => {
    const https = { ...authSettings, origin: 'https://vagar.example.com' }
    const response = await logIn({ Origin: https.origin }, undefined, createApp(db, https))
    expect(response.headers.getSetCookie()).toEqual([
      expect.stringMatching(/^__Secure-better-auth\.session_token=.+; Secure;/),
    ])
  })

  test('answers the same to a wrong password and an unknown email', async () => {
    const wrong = await logIn({}, { email, password: 'wrong' })
    const unknown = await logIn({}, { email: 'nobody@example.com', password })
    expect(wrong.headers.getSetCookie()).toEqual([])
    const answer = { error: 'wrong_credentials', message: expect.any(String) }
    expect([wrong.status, await wrong.json()]).toEqual([401, answer])
    expect([unknown.status, await unknown.json()]).toEqual([401, answer])
  })

  test('validates what is sent', async () => {
    for (const body of [{}, { email: 'x', password }, { email, password, rememberMe: true }]) {
      expect(await errorOf(await logIn({}, body))).toEqual([422, 'validation_error'])
    }
  })

  test('is limited per address, and counted where every server sees it', async () => {
    const strict = createApp(db, { ...authSettings, limitAttempts: true })
    const guess = (ip: string) =>
      logIn({ 'X-Forwarded-For': ip }, { email, password: 'wrong' }, strict)

    for (let i = 0; i < 5; i++) expect((await guess('192.0.2.1')).status).toBe(401)
    expect(await errorOf(await guess('192.0.2.1'))).toEqual([429, 'too_many_requests'])
    expect((await guess('192.0.2.2')).status).toBe(401)
    const counts = await db.select().from(rateLimits).orderBy(desc(rateLimits.count))
    expect(counts.map(({ count }) => count)).toEqual([5, 1])
    // The address itself is not stored.
    for (const { key } of counts) expect(key).toMatch(/^[0-9a-f:]{39}\|\/sign-in\/email$/)
    expect(JSON.stringify(counts)).not.toContain('192.0.2')
  })

  test('an unexpected error reveals and logs nothing personal', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    await db.execute(sql`alter table users rename to users_away`)
    const response = await logIn().finally(() =>
      db.execute(sql`alter table users_away rename to users`),
    )
    expect([response.status, await response.json()]).toEqual([
      500,
      { error: 'internal_error', message: 'Something went wrong.' },
    ])
    expect(log.mock.calls).toEqual([['Unhandled error']])
    log.mockRestore()
  })
})

describe('demo', () => {
  test('signs in without a password', async () => {
    const response = await enterDemo()
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ name: 'Demo', role: 'demo' })
    const { call } = client(app, { Cookie: cookieOf(response) })
    expect((await call('GET', '/staff/me')).body).toEqual({ name: 'Demo', role: 'demo' })
  })

  test('no password opens the demo account', async () => {
    const response = await logIn({}, { email: demoEmail, password: 'demo' })
    expect(await errorOf(response)).toEqual([401, 'wrong_credentials'])
  })

  test('visitors do not end each other’s sessions', async () => {
    const [one, two] = [await signIn(app, 'demo'), await signIn(app, 'demo')]
    expect((await one('POST', '/auth/sign-out')).status).toBe(200)
    expect((await one('GET', '/staff/me')).status).toBe(401)
    expect((await two('GET', '/staff/me')).status).toBe(200)
  })

  test('says so when the account does not exist', async () => {
    await db.delete(users).where(eq(users.email, demoEmail))
    expect(await errorOf(await enterDemo())).toEqual([503, 'demo_unavailable'])
    await saveDemoAccount(db)
    expect((await enterDemo()).status).toBe(200)
  })

  test('stores no address or browser of visitors', async () => {
    await enterDemo({ 'X-Forwarded-For': '192.0.2.1', 'User-Agent': 'Browser' })
    expect(await db.select().from(sessions)).toMatchObject([{ ipAddress: null, userAgent: null }])
  })
})

describe('session', () => {
  test('is shown without its token, or as null', async () => {
    expect(await call('GET', '/auth/get-session')).toEqual({ status: 200, body: null })
    const staff = await signIn(app, 'staff')
    expect(await staff('GET', '/auth/get-session')).toEqual({
      status: 200,
      body: {
        user: { name: 'Sofia Example', email, role: 'staff' },
        session: { expiresAt: expect.stringMatching(/Z$/) },
      },
    })
  })

  test('ends when signing out, expiring or being tampered with', async () => {
    const cookie = cookieOf(await logIn())
    const me = async (Cookie: string) =>
      (await client(app, { Cookie }).call('GET', '/staff/me')).status
    expect(await me(cookie)).toBe(200)
    expect(await me(cookie.replace('=', '=x'))).toBe(401)
    expect(await me('better-auth.session_token=x.y')).toBe(401)

    await db.update(sessions).set({ expiresAt: new Date(Date.now() - 1000) })
    expect(await me(cookie)).toBe(401)

    const fresh = cookieOf(await logIn())
    expect(await me(fresh)).toBe(200)
    expect((await send('/auth/sign-out', { Origin: origin, Cookie: fresh })).status).toBe(200)
    expect(await me(fresh)).toBe(401)
  })

  test('is renewed while it is used', async () => {
    const Cookie = cookieOf(await logIn())
    const day = 24 * 60 * 60 * 1000
    await db.update(sessions).set({ expiresAt: new Date(Date.now() + day) })
    const response = await app.request('/api/staff/me', { headers: { Cookie } })
    expect(cookieOf(response)).toBe(Cookie)
    const [session] = await db.select().from(sessions)
    expect(session?.expiresAt.getTime()).toBeGreaterThan(Date.now() + 6 * day)
  })
})

test('a new password replaces the old one and ends its sessions', async () => {
  onTestFinished(() => saveStaffAccount(db, staffAccount))
  const account = { email: 'Rosa@example.com', name: 'Rosa', password: 'first-password' }
  await saveStaffAccount(db, account)
  const Cookie = cookieOf(await logIn({}, { email: account.email, password: account.password }))
  await saveStaffAccount(db, { ...account, name: 'Rosa Example', password: 'second-password' })

  expect((await client(app, { Cookie }).call('GET', '/staff/me')).status).toBe(401)
  expect((await logIn({}, { email: account.email, password: 'first-password' })).status).toBe(401)
  const response = await logIn({}, { email: account.email, password: 'second-password' })
  expect(await response.json()).toEqual({ name: 'Rosa Example', role: 'staff' })
})

test('there is one staff account, so another address replaces the old one', async () => {
  onTestFinished(() => saveStaffAccount(db, staffAccount))
  const old = await signIn(app, 'staff')
  const next = { email: 'eva@example.com', name: 'Eva', password: 'another-password' }
  await saveStaffAccount(db, next)

  expect((await old('GET', '/staff/me')).status).toBe(401)
  expect((await logIn()).status).toBe(401)
  expect((await logIn({}, { email: next.email, password: next.password })).status).toBe(200)
  expect((await enterDemo()).status).toBe(200)
})

describe('what better-auth offers', () => {
  const open = ['POST /sign-in/email', 'POST /sign-out', 'GET /get-session']

  test('is closed except for signing in, signing out and the session', async () => {
    const endpoints = Object.values(createAuth(db, authSettings).api).flatMap(
      ({ path, options }: { path?: string; options: { method?: string | string[] } }) =>
        [options.method ?? 'GET'].flat().map((method) => ({ method, path: path ?? '' })),
    )
    const closed = endpoints.filter(({ method, path }) => !open.includes(`${method} ${path}`))
    expect(closed.length).toBeGreaterThan(25)
    expect(closed.map(({ path }) => path)).toContain('/change-password')

    const staff = await signIn(app, 'staff')
    for (const { method, path } of [
      ...closed,
      { method: 'GET', path: '/sign-in/email' },
      { method: 'POST', path: '/sign-in/email/' },
      { method: 'POST', path: '/admin/set-role' },
      { method: 'GET', path: '' },
    ]) {
      const body = method === 'POST' ? {} : undefined
      expect([method, path, await staff(method, `/auth${path}`, body)]).toEqual([
        method,
        path,
        { status: 404, body: { error: 'not_found' } },
      ])
    }
  })
})

describe('requests from another site', () => {
  const Origin = 'https://evil.example.com'

  test('cannot sign in or out', async () => {
    const refused = [403, 'invalid_origin']
    expect(await errorOf(await logIn({ Origin }))).toEqual(refused)
    expect(await errorOf(await enterDemo({ Origin }))).toEqual(refused)

    const Cookie = cookieOf(await logIn())
    expect(await errorOf(await send('/auth/sign-out', { Origin, Cookie }))).toEqual(refused)
    expect(await errorOf(await send('/auth/sign-out', { Cookie }))).toEqual(refused)
    expect((await client(app, { Cookie }).call('GET', '/staff/me')).status).toBe(200)
  })
})

describe('environment', () => {
  const local = {
    DATABASE_URL: 'postgres://app:app@localhost/restaurant',
    BETTER_AUTH_URL: 'http://localhost:5273',
    BETTER_AUTH_SECRET: 'local-only-secret-for-development-0000',
    CRON_SECRET: 'local-only-cron-secret-for-development',
  }
  const secret = 'x'.repeat(32)
  const cronSecret = 'y'.repeat(32)

  test('local values work only for local development', () => {
    expect(readEnv(local).auth).toEqual({
      origin: 'http://localhost:5273',
      secret: local.BETTER_AUTH_SECRET,
      cronSecret: local.CRON_SECRET,
      limitAttempts: false,
    })
    const own = { BETTER_AUTH_SECRET: secret, CRON_SECRET: cronSecret }
    for (const production of [
      { NODE_ENV: 'production' },
      { BETTER_AUTH_URL: 'https://vagar.example.com' },
    ]) {
      for (const name of ['BETTER_AUTH_SECRET', 'CRON_SECRET'] as const) {
        const env = { ...local, ...production, ...own, [name]: local[name] }
        expect(() => readEnv(env)).toThrow(name)
      }
      expect(readEnv({ ...local, ...production, ...own }).auth).toEqual({
        origin: production.BETTER_AUTH_URL ?? local.BETTER_AUTH_URL,
        secret,
        cronSecret,
        limitAttempts: true,
      })
    }
  })

  test('refuses missing or weak values', () => {
    const broken = [
      { DATABASE_URL: undefined },
      { BETTER_AUTH_URL: undefined },
      { BETTER_AUTH_SECRET: undefined },
      { BETTER_AUTH_SECRET: 'short' },
      { CRON_SECRET: undefined },
      { CRON_SECRET: 'x'.repeat(31) },
      { BETTER_AUTH_URL: 'vagar.example.com' },
      {
        BETTER_AUTH_URL: 'http://vagar.example.com',
        BETTER_AUTH_SECRET: secret,
        CRON_SECRET: cronSecret,
      },
    ]
    for (const change of broken) expect(() => readEnv({ ...local, ...change })).toThrow()
  })
})
