import { eq } from 'drizzle-orm'
import { describe, expect, test } from 'vitest'
import { localParts, slotsOn } from '../src/booking/slots.ts'
import { config } from '../src/config.ts'
import { bookings, sessions, type Booking } from '../src/db/schema.ts'
import { resetDemo } from '../src/demo.ts'
import { authSettings, fill, instant, row, setupApp, signIn } from './helpers.ts'

const { db, app, book } = setupApp()

const load = () => db.select().from(bookings).orderBy(bookings.id)
const withoutId = (list: Booking[]) => list.map((booking) => ({ ...booking, id: 0 }))
const before = (a: Temporal.Instant, b: Temporal.Instant) => Temporal.Instant.compare(a, b) < 0
const dayOf = (booking: Booking) => Temporal.PlainDate.from(localParts(booking.startsAt).date)

/** During Saturday dinner. */
const dinner = instant('2027-03-13T20:40:00Z')
/** As `pnpm db:demo` does it. */
const keep = { visitorsToo: false }

describe('invented bookings', () => {
  test.each([
    ['a Monday', '2027-03-01T10:00:00Z'],
    ['a Saturday during dinner', dinner.toString()],
    ['the day before the clocks go forward', '2027-03-27T20:00:00Z'],
    ['the day the clocks go forward', '2027-03-28T00:59:00Z'],
    ['the day after the clocks went forward', '2027-03-28T23:30:00Z'],
    ['the day before the clocks go back', '2027-10-30T22:59:00Z'],
    ['the day the clocks go back', '2027-10-31T01:30:00Z'],
    ['the day after the clocks went back', '2027-11-01T00:00:00Z'],
  ])('follow every rule on %s', async (_, at) => {
    const now = instant(at)
    const count = await resetDemo(db, now, keep)
    const made = await load()
    expect(made).toHaveLength(count)
    expect(count).toBeGreaterThan(300)

    const today = Temporal.PlainDate.from(localParts(now).date)
    for (const booking of made) {
      const { date, time } = localParts(booking.startsAt)
      const slot = slotsOn(date, booking.partySize).find((candidate) => candidate.time === time)
      expect(slot?.endsAt.toString()).toBe(booking.endsAt.toString())
      expect(dayOf(booking).dayOfWeek).not.toBe(1)
      expect(Math.abs(today.until(dayOf(booking)).days)).toBeLessThanOrEqual(21)
      expect(config.tables.find(({ id }) => id === booking.tableId)?.seats).toBeGreaterThanOrEqual(
        booking.partySize,
      )

      expect(booking.invented).toBe(true)
      expect(booking.email ?? 'a@example.com').toMatch(/^[a-z.]+@example\.com$/)
      expect(booking.phone).toMatch(/^\+351 900 000 0\d\d$/)
      expect(before(booking.createdAt, now)).toBe(true)
      expect(before(booking.createdAt, booking.startsAt)).toBe(true)

      expect(booking.leavesAt === null).toBe(booking.status === 'cancelled')
      if (before(now, booking.startsAt.subtract({ minutes: 5 }))) {
        expect(['confirmed', 'cancelled']).toContain(booking.status)
      }
      if (before(booking.endsAt.add({ minutes: 40 }), now)) {
        expect(['completed', 'cancelled', 'no_show']).toContain(booking.status)
      }
    }
  })

  test('look like a restaurant, with busy weekends and mixed parties', async () => {
    await resetDemo(db, dinner, keep)
    const made = await load()
    const count = (test: (booking: Booking) => boolean) => made.filter(test).length

    const past = made.filter((booking) => dayOf(booking).toString() < '2027-03-13')
    const perDay = (weekdays: number[]) =>
      past.filter((booking) => weekdays.includes(dayOf(booking).dayOfWeek)).length / weekdays.length
    expect(perDay([5, 6, 7])).toBeGreaterThan(1.3 * perDay([2, 3, 4]))

    expect(new Set(made.map(({ partySize }) => partySize)).size).toBe(8)
    for (const status of ['no_show', 'cancelled', 'completed', 'confirmed'] as const) {
      expect(count((booking) => booking.status === status)).toBeGreaterThan(3)
    }
    expect(count(({ status }) => status === 'seated')).toBeGreaterThan(5)
    expect(count(({ notes }) => notes !== null)).toBeGreaterThan(made.length / 5)
    expect(count(({ locale }) => locale === 'en')).toBeGreaterThan(made.length / 4)
  })

  test('are the same every time on the same day', async () => {
    await resetDemo(db, dinner, keep)
    const first = await load()
    await resetDemo(db, dinner, keep)
    expect(withoutId(await load())).toEqual(withoutId(first))

    // Later that day, only what happened in between is different.
    await resetDemo(db, dinner.add({ hours: 2 }), keep)
    const later = (await load()).map((booking, i) => ({ ...booking, status: first[i]?.status }))
    expect(withoutId(later as Booking[])).toEqual(withoutId(first))
  })
})

describe('bookings of visitors', () => {
  test('stay, even where invented ones would go', async () => {
    const visitors = [
      ...fill('2027-03-12T12:00:00Z', '2027-03-12T23:00:00Z'),
      row(1, '2027-03-13T19:00:00Z', '2027-03-13T23:00:00Z', { status: 'seated' }),
      row(2, '2027-03-13T19:00:00Z', '2027-03-13T23:00:00Z', { status: 'cancelled' }),
    ]
    await db.insert(bookings).values(visitors)
    const existing = await load()
    for (let i = 0; i < 2; i++) expect(await resetDemo(db, dinner, keep)).toBeGreaterThan(300)

    expect((await load()).filter(({ invented }) => !invented)).toEqual(existing)
  })

  test('include an invented one with a new contact, which is not made twice', async () => {
    const count = await resetDemo(db, dinner, keep)
    const demo = await signIn(app, 'demo')
    const { bookings: today } = (await demo('GET', '/staff/day?date=2027-03-13')).body
    const { id, code } = today.find(({ status }: Booking) => status === 'seated')
    expect((await demo('PATCH', `/staff/bookings/${id}`, { name: 'Ana Example' })).status).toBe(200)

    expect(await resetDemo(db, dinner, keep)).toBe(count - 1)
    const same = await db.select().from(bookings).where(eq(bookings.code, code))
    expect(same).toMatchObject([{ id, name: 'Ana Example', invented: false }])
  })

  test('can be made and changed while the demo is replaced', async () => {
    await resetDemo(db, dinner, keep)
    const staff = await signIn(app, 'staff')
    const ids = (await load()).slice(-8).map(({ id }) => id)
    const results = await Promise.all([
      ...ids.map((id) => staff('PATCH', `/staff/bookings/${id}`, { time: '12:30' })),
      resetDemo(db, dinner, keep).then(() => ({ status: 200 })),
      ...ids.map(() => book('2027-03-19', '20:00')),
      resetDemo(db, dinner, keep).then(() => ({ status: 200 })),
    ])
    const statuses = results.map(({ status }) => status)
    expect(statuses.filter((status) => ![200, 201, 404, 409].includes(status))).toEqual([])
  })
})

test('creates the demo account and clears expired sessions', async () => {
  await db.delete(sessions)
  await signIn(app, 'demo')
  await db.update(sessions).set({ expiresAt: new Date(0) })
  await signIn(app, 'demo')
  await resetDemo(db, dinner, keep)
  expect(await db.$count(sessions)).toBe(1)
  const headers = { Origin: authSettings.origin }
  expect((await app.request('/api/staff/demo', { method: 'POST', headers })).status).toBe(200)
})
