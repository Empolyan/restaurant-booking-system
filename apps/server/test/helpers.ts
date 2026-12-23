import { randomBytes } from 'node:crypto'
import { afterAll, beforeEach, inject } from 'vitest'
import { createApp } from '../src/app.ts'
import { config } from '../src/config.ts'
import { connect } from '../src/db/client.ts'
import { bookings } from '../src/db/schema.ts'

export const instant = (iso: string) => Temporal.Instant.from(iso)

/** A Monday morning. The booking window reaches until Friday 30 April 2027. */
export const defaultNow = '2027-03-01T10:00:00Z'

export const customer = {
  name: 'Ana Example',
  email: 'ana@example.com',
  phone: '+351 900 000 000',
  locale: 'pt',
}

export const authSettings = {
  origin: 'http://localhost:5273',
  secret: 'only-for-tests'.repeat(3),
  cronSecret: 'only-for-the-reset-in-tests-0000',
  limitAttempts: false,
}

export const staffAccount = {
  name: 'Sofia Example',
  email: 'staff@example.com',
  password: 'only-for-tests',
}

/** Made by the browser of the visitor. */
export const newToken = () => randomBytes(32).toString('base64url')

/** An app on the test database, with no bookings and a clock that tests can set. */
export function setupApp() {
  const { db, close } = connect(inject('databaseUrl'))
  const clock = { now: instant(defaultNow) }
  const app = createApp(db, authSettings, () => clock.now)

  beforeEach(async () => {
    await db.delete(bookings)
    clock.now = instant(defaultNow)
  })
  afterAll(close)

  return { db, app, clock, ...client(app) }
}

type App = ReturnType<typeof createApp>

/** The session cookie as a browser would send it back. */
export const cookieOf = (response: Response) =>
  response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(';')[0])
    .join('; ')

/** Signs in and returns calls that carry the session, as if from the site. */
export async function signIn(app: App, role: 'staff' | 'demo') {
  const { origin } = authSettings
  const { email, password } = staffAccount
  const response =
    role === 'demo'
      ? await app.request('/api/staff/demo', { method: 'POST', headers: { Origin: origin } })
      : await app.request('/api/auth/sign-in/email', {
          method: 'POST',
          headers: { Origin: origin, 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password }),
        })
  return client(app, { Origin: origin, Cookie: cookieOf(response) }).call
}

/** Short calls to the API. They return the status next to the parsed body. */
export function client(app: App, extraHeaders = {}) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- tests check the shape
  async function call(method: string, path: string, body?: unknown, token?: string): Promise<any> {
    const response = await app.request(`/api${path}`, {
      method,
      headers: {
        ...(body !== undefined && { 'Content-Type': 'application/json' }),
        ...(token !== undefined && { Authorization: `Bearer ${token}` }),
        ...extraHeaders,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    return { status: response.status, body: await response.json() }
  }

  return {
    call,
    /** Returns the private token along with the booking. */
    async book(date: string, time: string, partySize = 2, extra = {}) {
      const input = { date, time, partySize, ...customer, manageToken: newToken(), ...extra }
      const { status, body } = await call('POST', '/bookings', input)
      const { manageToken } = input
      return { status, body: status < 300 ? { booking: body, manageToken } : body }
    },
    availability: async (date: string, partySize = 2) =>
      (await call('GET', `/availability?date=${date}&partySize=${partySize}`)).body,
    times: async (date: string, partySize = 2): Promise<string[]> =>
      (await call('GET', `/availability?date=${date}&partySize=${partySize}`)).body.slots.map(
        (slot: { time: string }) => slot.time,
      ),
  }
}

type NewBooking = typeof bookings.$inferInsert
let counter = 0

/** A row for inserting straight into the database, past all application rules. */
export function row(tableId: number, startsAt: string, endsAt: string, extra: Partial<NewBooking> = {}) {
  counter += 1
  return {
    code: `RAW${counter}`,
    tokenHash: `raw-${counter}`,
    tableId,
    startsAt: instant(startsAt),
    endsAt: instant(endsAt),
    partySize: 2,
    name: 'Rui Example',
    email: 'rui@example.com',
    phone: '+351 900 000 001',
    locale: 'pt',
    ...extra,
  } satisfies NewBooking
}

/** Occupies every table that seats at least `seats`, except the given ones. */
export function fill(startsAt: string, endsAt: string, seats = 1, except: number[] = []) {
  return config.tables
    .filter((table) => table.seats >= seats && !except.includes(table.id))
    .map((table) => row(table.id, startsAt, endsAt))
}
