import { afterAll, beforeEach, describe, expect, inject, test } from 'vitest'
import { createApp } from '../src/app.ts'
import { connect } from '../src/db/client.ts'
import { bookings, rateLimits, visitorBookings } from '../src/db/schema.ts'
import {
  authSettings,
  client,
  cookieOf,
  fill,
  newToken,
  setupApp,
  staffAccount,
} from './helpers.ts'

const { db, clock, book: bookFreely } = setupApp()
const online = { ...authSettings, limitAttempts: true }
const entrance = createApp(db, online, () => clock.now)

// Every request reaches another server, as they may online.
const servers = Array.from({ length: 6 }, () => connect(inject('databaseUrl')))
const apps = servers.map((server) => createApp(server.db, online, () => clock.now))
afterAll(() => Promise.all(servers.map((server) => server.close())))

let requests = 0
/** Someone with this address, signed in or not. */
function from(address: string, headers = {}) {
  const callers = apps.map((app) => client(app, { 'X-Forwarded-For': address, ...headers }))
  const next = () => {
    const caller = callers[requests++ % callers.length]
    if (!caller) throw new Error('There are no servers')
    return caller
  }
  return {
    call: (method: string, path: string, body?: object) => next().call(method, path, body),
    book: (time = '19:30', extra = {}, date = '2027-03-10') => next().book(date, time, 2, extra),
  }
}
const [home, office] = ['192.0.2.1', '192.0.2.2']

async function signInFrom(address: string, role: 'staff' | 'demo') {
  const headers = { Origin: online.origin, 'X-Forwarded-For': address }
  const { email, password } = staffAccount
  const response = await (role === 'demo'
    ? entrance.request('/api/staff/demo', { method: 'POST', headers })
    : entrance.request('/api/auth/sign-in/email', {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      }))
  expect(response.status).toBe(200)
  const { call } = from(address, { Origin: online.origin, Cookie: cookieOf(response) })
  return (time = '20:00') =>
    call('POST', '/staff/bookings', { date: '2027-03-11', time, partySize: 2, name: 'Ana Example' })
}

const refused = { status: 429, body: { error: 'too_many_bookings' } }
const times = <T>(count: number, run: () => Promise<T>) =>
  Promise.all(Array.from({ length: count }, run))
const countOf = (results: { status: number }[], status: number) =>
  results.filter((result) => result.status === status).length

beforeEach(async () => {
  await db.delete(visitorBookings)
  await db.delete(rateLimits)
})

test('ten new bookings in 24 hours, for each address', async () => {
  const start = clock.now
  for (let i = 0; i < 10; i++) {
    clock.now = start.add({ minutes: i })
    expect((await from(home).book()).status).toBe(201)
  }
  expect(await from(home).book()).toMatchObject(refused)
  expect((await from(office).book()).status).toBe(201)

  clock.now = start.add({ hours: 24 }).subtract({ seconds: 1 })
  expect(await from(home).book()).toMatchObject(refused)
  // The first one is a day old now, the second is not.
  clock.now = start.add({ hours: 24 })
  expect((await from(home).book()).status).toBe(201)
  expect(await from(home).book()).toMatchObject(refused)
})

test('counts right when requests arrive at the same time', async () => {
  const results = await times(24, () => from(home).book('19:30', {}, '2027-03-12'))
  expect([countOf(results, 201), countOf(results, 429)]).toEqual([10, 14])
  expect(await db.$count(bookings)).toBe(10)
})

describe('the same token', () => {
  test('counts once and is answered even after the limit', async () => {
    const manageToken = newToken()
    await from(home).book('19:30', { manageToken })
    const repeated = await times(12, () => from(home).book('19:30', { manageToken }))
    expect(countOf(repeated, 200)).toBe(12)
    expect(countOf(await times(9, () => from(home).book()), 201)).toBe(9)
    expect(await from(home).book()).toMatchObject(refused)
    expect((await from(home).book('19:30', { manageToken })).status).toBe(200)
  })

  test('sent many times at once books the last one that is allowed', async () => {
    await times(9, () => from(home).book())
    const manageToken = newToken()
    const results = await times(12, () => from(home).book('19:30', { manageToken }))
    expect([countOf(results, 201), countOf(results, 200)]).toEqual([1, 11])
    expect(await db.$count(visitorBookings)).toBe(10)
  })
})

test('refused bookings do not count', async () => {
  await db.insert(bookings).values(fill('2027-03-12T19:00:00Z', '2027-03-12T23:00:00Z'))
  const answers = [
    ...(await times(6, () => from(home).book('19:30', {}, '2027-03-12'))),
    ...(await times(3, () => from(home).book('19:45'))),
    ...(await times(3, () => from(home).book('19:30', { email: 'x' }))),
  ]
  expect([countOf(answers, 409), countOf(answers, 422)]).toEqual([6, 6])
  expect(countOf(await times(11, () => from(home).book()), 201)).toBe(10)
})

test('the site and the demo count together, and staff have no limit', async () => {
  const [demo, staff] = [await signInFrom(home, 'demo'), await signInFrom(home, 'staff')]
  expect(countOf(await times(5, () => from(home).book()), 201)).toBe(5)
  expect(countOf(await times(4, () => demo()), 201)).toBe(4)
  expect((await staff()).status).toBe(201)
  expect((await demo()).status).toBe(201)

  expect(await demo()).toMatchObject(refused)
  expect(await from(home).book()).toMatchObject(refused)
  expect(countOf(await times(3, () => staff('21:30')), 201)).toBe(3)
  // Only the address counts, not who is signed in.
  expect((await (await signInFrom(office, 'demo'))('12:00')).status).toBe(201)
})

test('no address can be read in the database', async () => {
  const guest = '2001:db8:1:2::3'
  for (const address of [home, guest]) {
    await from(address).book()
    await signInFrom(address, 'demo')
  }
  const visitors = (await db.select().from(visitorBookings)).map(({ visitor }) => visitor)
  expect(visitors).toEqual([
    expect.stringMatching(/^[0-9a-f]{64}$/),
    expect.stringMatching(/^[0-9a-f]{64}$/),
  ])
  const counters = await db.select().from(rateLimits)
  expect(counters).toHaveLength(2)
  expect(JSON.stringify([visitors, counters])).not.toMatch(/192\.0\.2|2001:|db8:/)

  // Another secret, another code: a list of all addresses does not help to find one.
  const other = createApp(db, { ...online, secret: 'another-secret'.repeat(3) }, () => clock.now)
  await client(other, { 'X-Forwarded-For': home }).book('2027-03-10', '12:00')
  const all = (await db.select().from(visitorBookings)).map(({ visitor }) => visitor)
  expect(new Set(all).size).toBe(3)
})

test('the addresses of one home network count as one', async () => {
  let host = 0
  const results = await times(11, () => from(`2001:db8:1:2::${++host}`).book())
  expect([countOf(results, 201), countOf(results, 429)]).toEqual([10, 1])
  expect((await from('2001:db8:1:3::1').book()).status).toBe(201)
})

test('there is no limit outside production', async () => {
  const results = await times(12, () => bookFreely('2027-03-10', '19:30'))
  expect(countOf(results, 201)).toBe(12)
  expect(await db.$count(visitorBookings)).toBe(0)
})

