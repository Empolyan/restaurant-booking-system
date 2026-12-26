import { once } from 'node:events'
import { connect as dial, createServer, type AddressInfo } from 'node:net'
import { eq } from 'drizzle-orm'
import { beforeEach, expect, inject, test } from 'vitest'
import { createApp } from '../src/app.ts'
import { connect } from '../src/db/client.ts'
import { bookings, rateLimits, sessions, visitorBookings } from '../src/db/schema.ts'
import { resetDemo } from '../src/demo.ts'
import { authSettings, client, fill, instant, newToken, setupApp, signIn } from './helpers.ts'

const { db, app, clock, call, book } = setupApp()

/** A Wednesday, about when Vercel calls. */
const night = instant('2027-03-10T04:12:00Z')
const reset = (secret = authSettings.cronSecret, on = call) =>
  on('GET', '/cron/reset', undefined, secret)
const invented = () => db.$count(bookings, eq(bookings.invented, true))

beforeEach(async () => {
  clock.now = night
  await db.delete(sessions)
  await db.delete(rateLimits)
  await db.delete(visitorBookings)
})

test('needs the secret', async () => {
  const { body } = await book('2027-03-11', '19:30')
  const refused = async (Authorization?: string) => {
    const headers = Authorization === undefined ? undefined : { Authorization }
    const response = await app.request('/api/cron/reset', { headers })
    expect([Authorization, response.status, await response.text()]).toEqual([Authorization, 401, ''])
  }
  const { cronSecret } = authSettings
  await refused()
  await refused('')
  await refused(cronSecret)
  await refused(`Basic ${cronSecret}`)
  await refused(`Bearer ${cronSecret}x`)
  await refused(`Bearer ${cronSecret.slice(0, -1)}`)
  await refused(`Bearer ${authSettings.secret}`)
  await refused('Bearer undefined')
  expect((await call('GET', '/bookings/manage', undefined, body.manageToken)).status).toBe(200)
  expect(await invented()).toBe(0)
})

test('is not in the document of the API', async () => {
  expect(JSON.stringify((await call('GET', '/openapi.json')).body)).not.toContain('cron')
})

test('removes every booking and makes the invented ones anew', async () => {
  await resetDemo(db, night, { visitorsToo: false })
  const count = await invented()
  // Where invented ones would go as well.
  await db.delete(bookings)
  await db.insert(bookings).values(fill('2027-03-12T12:00:00Z', '2027-03-12T23:00:00Z'))
  const { body } = await book('2027-03-11', '19:30')
  const demo = await signIn(app, 'demo')
  const wish = { date: '2027-03-13', time: '19:30', partySize: 2, name: 'Ana Example' }
  expect((await demo('POST', '/staff/bookings', wish)).status).toBe(201)

  expect(await reset()).toEqual({ status: 200, body: { bookings: count } })
  expect(await invented()).toBe(count)
  expect(await db.$count(bookings)).toBe(count)

  // The private link leads nowhere now, and says so as for any unknown one.
  const gone = await call('GET', '/bookings/manage', undefined, body.manageToken)
  expect(gone).toMatchObject({ status: 404, body: { error: 'booking_not_found' } })
  expect(gone).toEqual(await call('GET', '/bookings/manage', undefined, newToken()))
})

test('ends the sessions of the demo, and no others', async () => {
  const [demo, staff] = [await signIn(app, 'demo'), await signIn(app, 'staff')]
  expect((await reset()).status).toBe(200)
  expect((await demo('GET', '/staff/me')).status).toBe(401)
  expect((await staff('GET', '/staff/me')).status).toBe(200)
  expect((await (await signIn(app, 'demo'))('GET', '/staff/me')).status).toBe(200)
})

test('drops counters that are older than a day', async () => {
  const dayAgo = night.subtract({ hours: 24 })
  const counter = (key: string, at: Temporal.Instant) => ({
    id: key,
    key,
    count: 1,
    lastRequest: at.epochMilliseconds,
  })
  await db
    .insert(rateLimits)
    .values([counter('old', dayAgo), counter('new', dayAgo.add({ seconds: 1 }))])
  await db.insert(visitorBookings).values([
    { visitor: 'old', madeAt: dayAgo },
    { visitor: 'new', madeAt: dayAgo.add({ seconds: 1 }) },
  ])
  await reset()
  expect((await db.select().from(rateLimits)).map(({ key }) => key)).toEqual(['new'])
  expect((await db.select().from(visitorBookings)).map(({ visitor }) => visitor)).toEqual(['new'])
})

test('can arrive several times at once, while people book and change', async () => {
  const servers = Array.from({ length: 8 }, () => connect(inject('databaseUrl')))
  const apps = servers.map((server) => createApp(server.db, authSettings, () => clock.now))
  const visitors = apps.map((app) => client(app))
  await reset()
  const count = await invented()

  for (let round = 0; round < 4; round++) {
    const results = await Promise.all(
      visitors.flatMap(({ call, book }, i) => [
        // Books, and changes the booking at once, which may be gone by then.
        book('2027-03-12', '20:00').then(async ({ status, body }) => {
          if (status !== 201) return { status }
          return call('PATCH', '/bookings/manage', { time: '20:30' }, body.manageToken)
        }),
        book('2027-03-13', '21:00'),
        ...(i % 3 === 0 ? [reset(undefined, call)] : []),
      ]),
    )
    const statuses = results.map(({ status }) => status)
    expect(statuses.filter((status) => ![200, 201, 404, 409].includes(status))).toEqual([])
  }
  // Invented bookings are there once.
  expect(await invented()).toBe(count)
  await reset()
  expect(await db.$count(bookings)).toBe(count)
  await Promise.all(servers.map((server) => server.close()))
})

test('tries again when the database does not answer at first', async () => {
  const url = new URL(inject('databaseUrl'))
  const { hostname, port } = url
  let calls = 0
  const door = createServer((socket) => {
    calls += 1
    if (calls === 1) return socket.destroy()
    const database = dial(Number(port), hostname)
    socket.on('error', () => database.destroy()).pipe(database)
    database.on('error', () => socket.destroy()).pipe(socket)
  }).listen(0, '127.0.0.1')
  await once(door, 'listening')
  url.hostname = '127.0.0.1'
  url.port = String((door.address() as AddressInfo).port)

  const server = connect(url.href)
  try {
    const slowApp = createApp(server.db, authSettings, () => night)
    expect((await reset(undefined, client(slowApp).call)).status).toBe(200)
    expect(await invented()).toBeGreaterThan(0)
  } finally {
    await server.close()
    door.close()
  }
})
