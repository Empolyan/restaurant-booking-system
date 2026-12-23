import { eq, sql } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, inject, test } from 'vitest'
import { createApp } from '../src/app.ts'
import { connect } from '../src/db/client.ts'
import { bookings, tables } from '../src/db/schema.ts'
import {
  authSettings,
  client,
  defaultNow,
  fill,
  instant,
  newToken,
  row,
  setupApp,
  signIn,
} from './helpers.ts'

const { db, app, call, book } = setupApp()

// One app and pool per customer, as if every request reached another server.
const servers = Array.from({ length: 12 }, () => connect(inject('databaseUrl')))
const apps = servers.map((server) =>
  createApp(server.db, authSettings, () => instant(defaultNow)),
)
const customers = apps.map((app) => client(app))
afterAll(() => Promise.all(servers.map((server) => server.close())))

const day = '2027-03-10'
const allDay = ['2027-03-10T12:00:00Z', '2027-03-10T23:00:00Z'] as const

const tablesInUse = async () =>
  (await db.select().from(bookings)).map((booking) => booking.tableId).sort((a, b) => a - b)

/** Resolves once another connection waits for a lock. */
const someoneWaits = () =>
  expect
    .poll(async () => {
      const { rows } = await db.execute(
        sql`select 1 from pg_stat_activity
            where datname = current_database() and wait_event_type = 'Lock'`,
      )
      return rows.length
    })
    .toBeGreaterThan(0)

test('exactly one of many simultaneous requests gets the last table', async () => {
  await db.insert(bookings).values(fill('2027-03-10T19:00:00Z', '2027-03-10T21:00:00Z', 1, [14]))
  const results = await Promise.all(customers.map((customer) => customer.book(day, '19:30')))

  expect(results.filter((result) => result.status === 201)).toHaveLength(1)
  const losers = results.filter((result) => result.status === 409)
  expect(losers).toHaveLength(customers.length - 1)
  for (const { body } of losers) {
    expect(body.error).toBe('slot_unavailable')
    expect(body.suggestions.map((slot: { time: string }) => slot.time)).toContain('21:00')
  }
})

test('simultaneous requests all succeed while tables are free', async () => {
  const results = await Promise.all(customers.map((customer) => customer.book(day, '19:30')))
  expect(results.map((result) => result.status)).toEqual(customers.map(() => 201))
  expect(await tablesInUse()).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])
})

test('the same request many times at once books one table', async () => {
  for (const except of [[], [14]]) {
    await db.delete(bookings)
    if (except.length > 0) await db.insert(bookings).values(fill(...allDay, 1, except))
    const before = await db.$count(bookings)
    const manageToken = newToken()
    const results = await Promise.all(
      customers.map((customer) => customer.book(day, '19:30', 2, { manageToken })),
    )
    expect(results.map(({ status }) => status).sort()).toEqual([...Array(11).fill(200), 201])
    expect(new Set(results.map(({ body }) => body.booking.code)).size).toBe(1)
    expect(await db.$count(bookings)).toBe(before + 1)
  }
})

test('takes the next table when the database rejects the first choice', async () => {
  await db.insert(bookings).values([row(1, ...allDay), row(3, ...allDay)])
  let request
  await db.transaction(async (tx) => {
    // Uncommitted, so the request still sees table 2 as free and has to wait for it.
    await tx.insert(bookings).values(row(2, ...allDay))
    request = book(day, '19:30')
    await someoneWaits()
  })
  expect(await request).toMatchObject({ status: 201 })
  expect(await tablesInUse()).toEqual([1, 2, 3, 4])
})

test('a change also takes the next table when the first choice is rejected', async () => {
  const { body } = await book(day, '12:00')
  let request
  await db.transaction(async (tx) => {
    await tx.insert(bookings).values(row(1, '2027-03-10T19:00:00Z', '2027-03-10T23:00:00Z'))
    request = call('PATCH', '/bookings/manage', { time: '19:30' }, body.manageToken)
    await someoneWaits()
  })
  expect(await request).toMatchObject({ status: 200, body: { time: '19:30' } })
  const [moved] = await db.select().from(bookings).where(eq(bookings.code, body.booking.code))
  expect(moved?.tableId).toBe(2)
})

test('simultaneous changes and new bookings never fail or overlap', async () => {
  const existing = await Promise.all(customers.slice(0, 6).map((c) => c.book(day, '19:00')))
  const results = await Promise.all([
    ...existing.map(({ body }, i) =>
      customers[i]?.call('PATCH', '/bookings/manage', { time: '20:00' }, body.manageToken),
    ),
    ...customers.map((customer) => customer.book(day, '19:30')),
  ])
  // 18 requests compete for 14 tables, and the database forbids overlaps.
  const statuses = results.map((result) => result.status)
  expect(statuses.every((status) => [200, 201, 409].includes(status))).toBe(true)
  expect(await db.$count(bookings)).toBe(6 + results.slice(6).filter((r) => r.status === 201).length)
})

test('a change that waits for a cancellation does not go through', async () => {
  const { body } = await book(day, '19:30')
  let request
  await db.transaction(async (tx) => {
    await tx.update(bookings).set({ status: 'cancelled' })
    request = call('PATCH', '/bookings/manage', { name: 'Eva Example' }, body.manageToken)
    await someoneWaits()
  })
  expect(await request).toMatchObject({ status: 409, body: { error: 'booking_not_active' } })
})

describe('staff and customers at the same time', () => {
  type Call = (typeof customers)[number]['call']
  let host: Call
  let staff: Call[]
  beforeAll(async () => {
    host = await signIn(app, 'staff')
    staff = await Promise.all(apps.slice(0, 6).map((app) => signIn(app, 'staff')))
  })
  const enter = (as: Call, extra = {}) =>
    as('POST', '/staff/bookings', { date: day, time: '19:30', partySize: 2, name: 'Ana', ...extra })
  const statusesOf = (results: { status: number }[]) => results.map(({ status }) => status).sort()

  test('exactly one gets the last table', async () => {
    await db.insert(bookings).values(fill('2027-03-10T19:00:00Z', '2027-03-10T23:00:00Z', 1, [14]))
    const results = await Promise.all([
      ...staff.map((as, i) => enter(as, i % 2 ? { tableId: 14 } : {})),
      ...customers.slice(6).map((customer) => customer.book(day, '19:30')),
    ])
    expect(statusesOf(results)).toEqual([201, ...Array(11).fill(409)])
  })

  test('exactly one gets a table that was freed by mistake', async () => {
    await db.insert(bookings).values(fill('2027-03-10T19:00:00Z', '2027-03-10T23:00:00Z', 1, [14]))
    const { body } = await enter(host, { tableId: 14 })
    await host('POST', `/staff/bookings/${body.id}/status`, { status: 'cancelled' })
    const results = await Promise.all([
      ...staff.map((as) => as('POST', `/staff/bookings/${body.id}/status`, { status: 'seated' })),
      ...customers.slice(6).map((customer) => customer.book(day, '19:30')),
    ])
    expect(statusesOf(results).filter((status) => status !== 409)).toHaveLength(1)
  })

  test('making a booking active again queues for its table', async () => {
    const { body } = await enter(host, { tableId: 1 })
    await db.update(bookings).set({ status: 'no_show' })
    let request
    await db.transaction(async (tx) => {
      await tx.select().from(tables).where(eq(tables.id, 1)).for('no key update')
      request = host('POST', `/staff/bookings/${body.id}/status`, { status: 'seated' })
      await someoneWaits()
      await tx.insert(bookings).values(row(1, ...allDay))
    })
    expect(await request).toMatchObject({ status: 409, body: { error: 'table_taken' } })
  })

  test('changes of status, table and time never fail or overlap', async () => {
    const made = await Promise.all(staff.map((as) => enter(as)))
    const results = await Promise.all(
      staff.flatMap((as, i) => [
        as('POST', `/staff/bookings/${made[i]?.body.id}/status`, { status: 'seated' }),
        as('PATCH', `/staff/bookings/${made[(i + 1) % 6]?.body.id}`, { tableId: 6 - i }),
        as('PATCH', `/staff/bookings/${made[(i + 2) % 6]?.body.id}`, { time: '20:00' }),
        enter(as, { tableId: i + 1, time: '21:00' }),
        customers[i + 6]?.book(day, '20:30'),
      ]),
    )
    expect(results.filter((result) => ![200, 201, 409].includes(result?.status))).toEqual([])
  })
})
