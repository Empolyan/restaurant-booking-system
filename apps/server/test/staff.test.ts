import { eq } from 'drizzle-orm'
import { beforeAll, beforeEach, describe, expect, test } from 'vitest'
import { bookings } from '../src/db/schema.ts'
import { client, fill, instant, row, setupApp, signIn } from './helpers.ts'

const { db, app, clock, call, book, availability } = setupApp()

type Call = typeof call
let staff: Call
let demo: Call
beforeAll(async () => {
  staff = await signIn(app, 'staff')
  demo = await signIn(app, 'demo')
})

const day = '2027-03-10'
const dinner = ['2027-03-10T19:00:00Z', '2027-03-10T20:30:00Z'] as const
const allDay = ['2027-03-10T12:00:00Z', '2027-03-10T23:00:00Z'] as const
const guest = { name: 'Ana Example' }

const insert = async (...rows: ReturnType<typeof row>[]) => {
  const ids = await db.insert(bookings).values(rows).returning({ id: bookings.id })
  return ids[0]?.id
}
const enter = (time: string, partySize = 2, extra = {}) =>
  staff('POST', '/staff/bookings', { date: day, time, partySize, ...guest, ...extra })
const change = (id: number | undefined, body: object, as = staff) =>
  as('PATCH', `/staff/bookings/${id}`, body)
const setStatus = (id: number | undefined, status: string, as = staff) =>
  as('POST', `/staff/bookings/${id}/status`, { status })
const dayOf = async (date: string, as = staff) => (await as('GET', `/staff/day?date=${date}`)).body
const refused = (status: number, error: string) => ({ status, body: { error } })

describe('access', () => {
  const routes = Object.entries(
    app.getOpenAPI31Document({ openapi: '3.1.0', info: { title: '', version: '' } }).paths ?? {},
  ).flatMap(([path, methods]) =>
    Object.keys(methods)
      .filter(() => path.startsWith('/api/staff/') && path !== '/api/staff/demo')
      .map((method) => ({
        method: method.toUpperCase(),
        path: path.slice('/api'.length).replace('{id}', '1'),
      })),
  )

  test('every route refuses without a session, before looking at the request', async () => {
    expect(routes).toHaveLength(5)
    for (const { method, path } of [...routes, { method: 'GET', path: '/staff/unknown' }]) {
      const body = method === 'GET' ? undefined : { anything: 1 }
      const result = await call(method, path, body)
      expect([path, result]).toMatchObject([path, refused(401, 'not_signed_in')])
    }
  })

  test('changes must come from the site itself', async () => {
    const id = await insert(row(1, ...dinner))
    const response = await app.request('/api/staff/demo', {
      method: 'POST',
      headers: { Origin: 'http://localhost:5273' },
    })
    const Cookie = response.headers.getSetCookie()[0]?.split(';')[0]
    for (const headers of [{ Cookie }, { Cookie, Origin: 'https://evil.example.com' }]) {
      const { call } = client(app, headers)
      for (const { method, path } of routes.filter((route) => route.method !== 'GET')) {
        const result = await call(method, path.replace('1', String(id)), { status: 'cancelled' })
        expect(result).toMatchObject(refused(403, 'invalid_origin'))
      }
      expect((await call('GET', '/staff/me')).status).toBe(200)
    }
    expect((await dayOf(day)).bookings[0].status).toBe('confirmed')
  })
})

describe('day', () => {
  test('has everything the screens of a day need', async () => {
    clock.now = instant('2027-03-10T19:45:00Z')
    await insert(
      row(3, ...dinner, { status: 'seated', partySize: 2 }),
      row(1, '2027-03-10T12:00:00Z', '2027-03-10T13:30:00Z', { status: 'completed', partySize: 1 }),
      row(3, '2027-03-10T21:00:00Z', '2027-03-10T22:30:00Z', { partySize: 2 }),
      row(4, ...dinner, { status: 'cancelled' }),
      row(5, ...dinner, { status: 'no_show' }),
      row(6, '2027-03-11T19:00:00Z', '2027-03-11T20:30:00Z'),
      row(7, '2027-03-09T19:00:00Z', '2027-03-09T20:30:00Z'),
    )
    const body = await dayOf(day)
    expect(body).toMatchObject({
      date: day,
      closed: false,
      services: [
        { name: 'lunch', opens: '12:00', closes: '15:00' },
        { name: 'dinner', opens: '19:00', closes: '23:00' },
      ],
      totals: { bookings: 3, guests: 5, tables: 2, occupiedNow: 1 },
    })
    expect(body.tables).toHaveLength(14)
    expect(body.tables[13]).toEqual({ id: 14, seats: 8 })
    const summary = body.bookings.map((b: { tableId: number; time: string; status: string }) => [
      b.time,
      b.tableId,
      b.status,
    ])
    expect(summary).toEqual([
      ['12:00', 1, 'completed'],
      ['19:00', 3, 'seated'],
      ['19:00', 4, 'cancelled'],
      ['19:00', 5, 'no_show'],
      ['21:00', 3, 'confirmed'],
    ])
    expect(body.bookings[1]).toEqual({
      id: expect.any(Number),
      code: expect.any(String),
      status: 'seated',
      tableId: 3,
      date: day,
      time: '19:00',
      startsAt: dinner[0],
      endsAt: dinner[1],
      partySize: 2,
      name: 'Rui Example',
      email: 'rui@example.com',
      phone: '+351 900 000 001',
      notes: null,
      hasNotes: false,
      contactHidden: false,
      locale: 'pt',
      createdAt: expect.stringMatching(/Z$/),
      allowedStatuses: ['completed', 'confirmed'],
    })
  })

  test('counts occupied tables only for today, and knows closed days', async () => {
    await insert(row(3, ...dinner, { status: 'seated' }))
    const { totals } = await dayOf(day)
    expect(totals).toEqual({ bookings: 1, guests: 2, tables: 1, occupiedNow: null })
    expect(await dayOf('2027-03-08')).toMatchObject({ closed: true, services: [], bookings: [] })
  })

  test('starts and ends at midnight in Lisbon', async () => {
    // In summer, the day in Lisbon starts at 23:00 UTC.
    await insert(
      row(1, '2027-03-28T22:59:00Z', '2027-03-28T23:30:00Z'),
      row(2, '2027-03-28T23:00:00Z', '2027-03-28T23:30:00Z'),
      row(3, '2027-03-28T00:00:00Z', '2027-03-28T00:30:00Z'),
    )
    const tables = async (date: string) =>
      (await dayOf(date)).bookings.map((booking: { tableId: number }) => booking.tableId)
    expect(await tables('2027-03-27')).toEqual([])
    expect(await tables('2027-03-28')).toEqual([3, 1])
    expect(await tables('2027-03-29')).toEqual([2])
  })

  test('needs a sensible date', async () => {
    for (const query of ['', '?date=10-03-2027', '?date=0000-01-01', '?date=9999-12-31']) {
      const result = await staff('GET', `/staff/day${query}`)
      expect(result).toMatchObject(refused(422, 'validation_error'))
    }
  })
})

describe('enter a booking', () => {
  test('needs only a name and takes the smallest free table', async () => {
    const { status, body } = await enter('19:30', 3)
    expect(status).toBe(201)
    expect(body).toMatchObject({
      status: 'confirmed',
      tableId: 7,
      date: day,
      time: '19:30',
      endsAt: '2027-03-10T21:00:00Z',
      name: 'Ana Example',
      email: null,
      phone: null,
      notes: null,
      allowedStatuses: ['seated', 'cancelled', 'no_show'],
    })
    expect((await dayOf(day)).bookings).toEqual([body])
    // Nobody holds a private link to it.
    const [stored] = await db.select().from(bookings)
    expect(stored?.tokenHash).toBeNull()
  })

  test('is not bound by the notice or the 60 days of customers', async () => {
    clock.now = instant('2027-03-10T18:59:00Z')
    expect((await enter('19:00')).status).toBe(201)
    expect((await enter('19:00', 2, { date: '2027-12-10' })).status).toBe(201)
    expect((await book(day, '19:00')).body.error).toBe('too_late')
  })

  test('allows the slot that is running now, but nothing earlier', async () => {
    clock.now = instant('2027-03-10T19:29:59Z')
    expect((await enter('19:00')).status).toBe(201)
    clock.now = instant('2027-03-10T19:30:00Z')
    expect(await enter('19:00')).toMatchObject(refused(422, 'too_late'))
    expect((await enter('19:30')).status).toBe(201)
    expect(await enter('19:30', 2, { date: '2027-03-09' })).toMatchObject(refused(422, 'too_late'))
  })

  test('keeps opening hours, slots and party size', async () => {
    const cases = [
      [{ date: '2027-03-15' }, 'closed'],
      [{ time: '19:15' }, 'invalid_time'],
      [{ time: '16:00' }, 'invalid_time'],
      [{ time: '21:30', partySize: 5 }, 'invalid_time'],
      [{ partySize: 9 }, 'validation_error'],
      [{ tableId: 15 }, 'validation_error'],
      [{ name: ' ' }, 'validation_error'],
      [{ email: 'x' }, 'validation_error'],
      [{ status: 'seated' }, 'validation_error'],
      [{ date: '9999-12-31' }, 'validation_error'],
    ] as const
    for (const [extra, error] of cases) {
      expect(await enter('19:30', 2, extra)).toMatchObject(refused(422, error))
    }
    expect(await db.$count(bookings)).toBe(0)
  })

  test('takes the chosen table if it is big enough and free', async () => {
    expect((await enter('19:30', 2, { tableId: 14 })).body.tableId).toBe(14)
    expect(await enter('20:30', 2, { tableId: 14 })).toMatchObject(refused(409, 'table_taken'))
    expect((await enter('21:00', 2, { tableId: 14 })).status).toBe(201)
    expect(await enter('19:30', 3, { tableId: 1 })).toMatchObject(refused(409, 'table_too_small'))
    expect(await db.$count(bookings)).toBe(2)
  })

  test('leaves the table to guests who stay past their time', async () => {
    clock.now = instant('2027-03-10T20:40:00Z')
    await insert(row(1, ...dinner, { status: 'seated' }), row(2, ...dinner, { status: 'completed' }))
    expect(await enter('20:30', 2, { tableId: 1 })).toMatchObject(refused(409, 'table_taken'))
    expect((await enter('20:30')).body.tableId).toBe(2)
    expect((await enter('21:00')).body.tableId).toBe(1)
    expect((await enter('20:30', 2, { date: '2027-03-11' })).body.tableId).toBe(1)
  })

  test('does not wait for guests whom someone forgot to clear yesterday', async () => {
    clock.now = instant('2027-03-10T20:40:00Z')
    await insert(row(1, '2027-03-09T19:00:00Z', '2027-03-09T20:30:00Z', { status: 'seated' }))
    expect((await enter('20:30')).body.tableId).toBe(1)
  })

  test('suggests times by the rules for staff when full', async () => {
    clock.now = instant('2027-03-10T19:10:00Z')
    await insert(...fill('2027-03-10T20:30:00Z', '2027-03-10T21:00:00Z'))
    const { status, body } = await enter('20:00')
    expect([status, body.error]).toEqual([409, 'slot_unavailable'])
    expect(body.suggestions.map((slot: { time: string }) => slot.time)).toEqual([
      '19:00',
      '21:00',
      '21:30',
    ])
  })

  test('counts for customers too', async () => {
    await insert(...fill(...allDay, 1, [14]))
    await enter('19:30')
    const { slots } = await availability(day)
    expect(slots.map((slot: { time: string }) => slot.time)).not.toContain('19:30')
  })
})

describe('change a booking', () => {
  test('changes time, party, table, contact and notes together', async () => {
    const { body } = await enter('19:30', 2, { phone: '+351 900 000 002', notes: 'Window seat' })
    const changed = await change(body.id, {
      date: '2027-03-12',
      time: '20:00',
      partySize: 5,
      tableId: 13,
      name: 'Eva Example',
      email: 'eva@example.com',
      phone: null,
      notes: null,
    })
    expect(changed).toEqual({
      status: 200,
      body: {
        ...body,
        date: '2027-03-12',
        time: '20:00',
        startsAt: '2027-03-12T20:00:00Z',
        endsAt: '2027-03-12T22:00:00Z',
        partySize: 5,
        tableId: 13,
        name: 'Eva Example',
        email: 'eva@example.com',
        phone: null,
        notes: null,
        hasNotes: false,
      },
    })
    expect((await dayOf('2027-03-12')).bookings).toEqual([changed.body])
  })

  test('moves to another table, if it is free and big enough', async () => {
    const id = await insert(row(1, ...dinner))
    await insert(row(2, ...dinner), row(3, dinner[1], '2027-03-10T22:00:00Z'))
    expect(await change(id, { tableId: 2, name: 'Eva' })).toMatchObject(refused(409, 'table_taken'))
    expect((await dayOf(day)).bookings[0]).toMatchObject({ tableId: 1, name: 'Rui Example' })
    expect(await change(id, { tableId: 3 })).toMatchObject({ status: 200, body: { tableId: 3 } })
    expect(await change(id, { tableId: 3, partySize: 3 })).toMatchObject(
      refused(409, 'table_too_small'),
    )
  })

  test('keeps the table of a party that grows or moves, unless it no longer fits', async () => {
    const id = await insert(row(8, ...dinner, { partySize: 3 }))
    expect((await change(id, { partySize: 4 })).body.tableId).toBe(8)
    expect((await change(id, { time: '20:00' })).body.tableId).toBe(8)
    await insert(row(8, '2027-03-10T12:00:00Z', '2027-03-10T13:30:00Z'))
    expect((await change(id, { time: '12:30' })).body.tableId).toBe(7)
    expect((await change(id, { partySize: 6 })).body.tableId).toBe(12)
  })

  test('changes a seated party after the start, but moves nobody into the past', async () => {
    const id = await insert(row(1, ...dinner, { status: 'seated' }))
    clock.now = instant('2027-03-10T20:15:00Z')
    expect(await change(id, { partySize: 3 })).toMatchObject({
      status: 200,
      body: { partySize: 3, tableId: 7, time: '19:00', status: 'seated' },
    })
    expect(await change(id, { tableId: 9, time: '19:00' })).toMatchObject({ status: 200 })
    expect(await change(id, { time: '19:30' })).toMatchObject(refused(422, 'too_late'))
    expect((await change(id, { time: '20:00' })).status).toBe(200)
  })

  test('a failed change leaves everything as it was', async () => {
    const { body } = await enter('19:30')
    await insert(...fill('2027-03-12T12:00:00Z', '2027-03-12T21:00:00Z'))
    const failed = await change(body.id, { date: '2027-03-12', time: '20:00', name: 'Eva' })
    expect(failed).toMatchObject({
      status: 409,
      body: { error: 'slot_unavailable', suggestions: [{ time: '21:00' }, { time: '21:30' }] },
    })
    for (const [patch, error] of [
      [{ time: '12:15' }, 'invalid_time'],
      [{ date: '2027-03-15' }, 'closed'],
      [{}, 'validation_error'],
      [{ status: 'seated' }, 'validation_error'],
    ] as const) {
      expect(await change(body.id, patch)).toMatchObject(refused(422, error))
    }
    expect((await dayOf(day)).bookings).toEqual([body])
  })

  test('is only for bookings that exist and are active', async () => {
    for (const status of ['cancelled', 'no_show', 'completed'] as const) {
      const id = await insert(row(1, ...dinner, { status }))
      expect(await change(id, { name: 'Eva' })).toMatchObject(refused(409, 'booking_not_active'))
    }
    expect(await change(999_999, { name: 'Eva' })).toMatchObject(refused(404, 'booking_not_found'))
    expect(await setStatus(999_999, 'seated')).toMatchObject(refused(404, 'booking_not_found'))
    for (const id of ['x', '0', '1.5', '99999999999']) {
      const result = await staff('PATCH', `/staff/bookings/${id}`, { name: 'Eva' })
      expect(result).toMatchObject(refused(422, 'validation_error'))
    }
  })
})

describe('status', () => {
  const all = ['confirmed', 'seated', 'completed', 'cancelled', 'no_show'] as const
  const during = {
    confirmed: ['seated', 'cancelled', 'no_show'],
    seated: ['completed', 'confirmed'],
    completed: ['confirmed', 'seated'],
    cancelled: ['confirmed', 'seated'],
    no_show: ['confirmed', 'seated'],
  }
  // Guests often leave late, so that click can still be corrected on the same day.
  const afterwards = { ...during, completed: ['seated'], cancelled: [], no_show: [] }
  const nextDay = { ...afterwards, completed: [] }

  test.each([
    ['until the end of the booking', '2027-03-10T20:29:59Z', during],
    ['once its time is over', dinner[1], afterwards],
    ['until midnight', '2027-03-10T23:59:59Z', afterwards],
    ['from the next day', '2027-03-11T00:00:00Z', nextDay],
  ])('allows these changes %s', async (_, now, rules) => {
    clock.now = instant(now)
    for (const from of all) {
      for (const to of all) {
        await db.delete(bookings)
        const id = await insert(row(1, ...dinner, { status: from }))
        expect((await dayOf(day)).bookings[0].allowedStatuses).toEqual(rules[from])
        const result = await setStatus(id, to)
        expect([from, to, result]).toMatchObject([
          from,
          to,
          (rules[from] as string[]).includes(to)
            ? { status: 200, body: { status: to } }
            : refused(409, 'status_not_allowed'),
        ])
      }
    }
  })

  test('cannot undo onto a table that is taken now', async () => {
    const { body } = await enter('19:30', 2, { tableId: 1 })
    expect((await setStatus(body.id, 'cancelled')).status).toBe(200)
    await enter('20:00', 2, { tableId: 1 })
    expect(await setStatus(body.id, 'confirmed')).toMatchObject(refused(409, 'table_taken'))
    expect(await setStatus(body.id, 'seated')).toMatchObject(refused(409, 'table_taken'))
    const bookingsNow = (await dayOf(day)).bookings
    expect(bookingsNow.map((b: { status: string }) => b.status)).toEqual(['cancelled', 'confirmed'])
  })

  test('cannot undo onto a table where the next party sits, even if the times do not overlap', async () => {
    const id = await insert(row(1, ...dinner, { status: 'completed' }))
    const next = row(1, dinner[1], '2027-03-10T22:00:00Z', { status: 'confirmed' })
    const nextId = await insert(next)
    for (const now of ['2027-03-10T20:20:00Z', '2027-03-10T20:40:00Z']) {
      clock.now = instant(now)
      await setStatus(nextId, 'seated')
      expect(await setStatus(id, 'seated')).toMatchObject(refused(409, 'table_taken'))
      await setStatus(nextId, 'confirmed')
      expect((await setStatus(id, 'seated')).status).toBe(200)
      await setStatus(id, 'completed')
    }
    // Who sits there on another day does not matter.
    await insert(row(1, '2027-03-11T19:00:00Z', '2027-03-11T20:30:00Z', { status: 'seated' }))
    expect((await setStatus(id, 'seated')).status).toBe(200)
  })

  test('cancelling frees the table', async () => {
    await insert(...fill(...allDay, 1, [14]))
    const { body } = await enter('19:30')
    expect((await book(day, '19:30')).status).toBe(409)
    await setStatus(body.id, 'cancelled')
    expect((await book(day, '19:30')).status).toBe(201)
  })
})

describe('contacts in the demo', () => {
  const real = {
    name: 'Maria de Fátima Example',
    email: 'maria@example.com',
    phone: '+351 900 000 003',
    notes: 'Allergic to shellfish',
  }
  const masked = {
    name: 'M. d. F. E.',
    email: '•••@•••',
    phone: '••• ••• •••',
    notes: null,
    hasNotes: true,
    contactHidden: true,
  }
  const open = { ...real, hasNotes: true, contactHidden: false }

  /** No part of the contact details may appear anywhere. */
  const expectHidden = (body: unknown) => {
    expect(JSON.stringify(body)).not.toMatch(/Maria|tima|maria|Allergic|000 003/)
  }
  let id: number | undefined
  beforeEach(async () => {
    id = await insert(row(1, ...dinner, { ...real, createdAt: instant('2027-03-01T10:00:00.003Z') }))
  })

  test('of visitors are masked in every answer', async () => {
    const wish = { date: day, time: '12:00', partySize: 2 }
    const created = await demo('POST', '/staff/bookings', { ...wish, ...real })
    const answers = [
      (await dayOf(day, demo)).bookings[0],
      (await change(id, { time: '20:00' }, demo)).body,
      (await setStatus(id, 'seated', demo)).body,
      created.body,
    ]
    for (const body of answers) {
      expect(body).toMatchObject(masked)
      expectHidden(body)
    }
    expectHidden(await dayOf(day, demo))
  })

  test('are open to staff', async () => {
    expect((await dayOf(day)).bookings[0]).toMatchObject(open)
    expect((await change(id, { time: '20:00' })).body).toMatchObject(open)
    expect((await setStatus(id, 'seated')).body).toMatchObject(open)
    expect((await enter('12:00', 2, real)).body).toMatchObject(open)
  })

  test('are open to everyone when invented', async () => {
    await db.update(bookings).set({ invented: true })
    expect((await dayOf(day, demo)).bookings[0]).toMatchObject(open)
    expect((await change(id, { time: '20:00', name: real.name }, demo)).body).toMatchObject(open)
    expect((await setStatus(id, 'seated', demo)).body).toMatchObject(open)
  })

  test('that are missing stay missing', async () => {
    await db.update(bookings).set({ email: null, phone: null, notes: null })
    expect((await dayOf(day, demo)).bookings[0]).toMatchObject({
      ...masked,
      email: null,
      phone: null,
      hasNotes: false,
    })
  })

  test('cannot be replaced by the masked ones', async () => {
    for (const patch of [{ name: masked.name }, { phone: null }, { time: '20:00', notes: 'Hi' }]) {
      expect(await change(id, patch, demo)).toMatchObject(refused(403, 'contact_hidden'))
    }
    expect((await dayOf(day)).bookings[0]).toMatchObject({ ...open, time: '19:00' })
  })

  test('cannot be guessed: a right one gets the same answer as a wrong one', async () => {
    const wrong = { name: 'Eva', email: 'eva@example.com', phone: '+351 900 000 009', notes: null }
    for (const guess of [...Object.entries(real), ...Object.entries(wrong)]) {
      const result = await change(id, Object.fromEntries([guess]), demo)
      expect([guess, result]).toMatchObject([guess, refused(403, 'contact_hidden')])
    }
    expect((await change(id, { partySize: 1 }, demo)).status).toBe(200)
  })

  test('that someone types over an invented one are hidden again', async () => {
    await db.update(bookings).set({ invented: true, name: 'Invented Example' })
    expect((await change(id, { name: real.name }, demo)).body).toMatchObject(masked)
    expectHidden(await dayOf(day, demo))
    const [stored] = await db.select().from(bookings).where(eq(bookings.name, real.name))
    expect(stored?.invented).toBe(false)
  })
})
