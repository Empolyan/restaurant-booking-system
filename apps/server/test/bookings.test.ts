import { createHash } from 'node:crypto'
import { inspect } from 'node:util'
import { eq, sql } from 'drizzle-orm'
import { describe, expect, test, vi } from 'vitest'
import { bookings } from '../src/db/schema.ts'
import { customer, fill, instant, newToken, row, setupApp } from './helpers.ts'

const { db, app, clock, call, book, times } = setupApp()

const day = '2027-03-10'
const allDay = ['2027-03-10T12:00:00Z', '2027-03-10T23:00:00Z'] as const

const tableOf = async (code: string) =>
  (await db.select().from(bookings).where(eq(bookings.code, code)))[0]?.tableId

const manage = (token: string) => call('GET', '/bookings/manage', undefined, token)
const change = (token: string, body: unknown) => call('PATCH', '/bookings/manage', body, token)
const cancel = (token: string) => call('POST', '/bookings/manage/cancel', undefined, token)

describe('create', () => {
  test('returns the booking', async () => {
    const { status, body } = await book(day, '19:30', 2, { notes: ' Window seat ' })
    expect(status).toBe(201)
    expect(body.booking).toEqual({
      code: expect.stringMatching(/^[A-Z2-9]{8}$/),
      status: 'confirmed',
      date: day,
      time: '19:30',
      startsAt: '2027-03-10T19:30:00Z',
      endsAt: '2027-03-10T21:00:00Z',
      partySize: 2,
      ...customer,
      notes: 'Window seat',
      canChange: true,
      changeDeadline: '2027-03-10T17:30:00Z',
    })
  })

  test('stores only the hash of the token', async () => {
    const { body } = await book(day, '19:30')
    const [stored] = await db.select().from(bookings)
    expect(stored?.tokenHash).toBe(createHash('sha256').update(body.manageToken).digest('hex'))
    expect(JSON.stringify(stored)).not.toContain(body.manageToken)
  })

  test('books once, however often the same request arrives', async () => {
    const manageToken = newToken()
    const first = await book(day, '19:30', 2, { manageToken })
    await db.insert(bookings).values(fill(...allDay, 1, [1]))
    // The visitor may have changed the form when no answer came.
    for (const [time, partySize] of [['19:30', 2], ['20:00', 8]] as const) {
      const again = await book(day, time, partySize, { manageToken })
      expect(again).toEqual({ status: 200, body: first.body })
    }
    expect((await manage(manageToken)).body).toEqual(first.body.booking)
  })

  test('uses real time on days when the clocks change', async () => {
    const spring = await book('2027-03-28', '12:00')
    expect(spring.body.booking).toMatchObject({
      time: '12:00',
      startsAt: '2027-03-28T11:00:00Z',
      endsAt: '2027-03-28T12:30:00Z',
    })
    clock.now = instant('2027-10-20T10:00:00Z')
    const autumn = await book('2027-10-31', '21:30')
    expect(autumn.body.booking).toMatchObject({
      time: '21:30',
      startsAt: '2027-10-31T21:30:00Z',
      endsAt: '2027-10-31T23:00:00Z',
    })
  })

  test('picks the smallest table that fits, then the lowest number', async () => {
    const chosen = []
    for (const partySize of [1, 2, 3, 5, 7]) {
      const { body } = await book(day, '19:30', partySize)
      chosen.push(await tableOf(body.booking.code))
    }
    expect(chosen).toEqual([1, 2, 7, 12, 14])
  })

  test('uses a larger table when the smaller ones are taken', async () => {
    await db.insert(bookings).values(fill(...allDay, 1, [13, 14]))
    const { body } = await book(day, '19:30', 2)
    expect(await tableOf(body.booking.code)).toBe(13)
  })

  test('allows back-to-back bookings on one table', async () => {
    await db.insert(bookings).values(fill(...allDay, 1, [14]))
    expect((await book(day, '20:30')).status).toBe(201)
    expect((await book(day, '19:00')).status).toBe(201)
    expect(await times(day)).toEqual(['12:00', '12:30', '13:00', '13:30'])
  })

  test('suggests the nearest free times of the day when full', async () => {
    await db.insert(bookings).values(fill('2027-03-10T20:30:00Z', '2027-03-10T21:00:00Z'))
    const { status, body } = await book(day, '20:00')
    expect(status).toBe(409)
    expect(body).toEqual({
      error: 'slot_unavailable',
      message: expect.any(String),
      suggestions: [
        { time: '13:30', startsAt: '2027-03-10T13:30:00Z' },
        { time: '19:00', startsAt: '2027-03-10T19:00:00Z' },
        { time: '21:00', startsAt: '2027-03-10T21:00:00Z' },
        { time: '21:30', startsAt: '2027-03-10T21:30:00Z' },
      ],
    })
  })

  test('refuses times outside the rules', async () => {
    clock.now = instant('2027-03-10T10:00:01Z')
    const cases = [
      ['2027-03-10', '12:00', 2, 'too_late'],
      ['2027-03-09', '12:00', 2, 'too_late'],
      ['2027-05-09', '12:00', 2, 'ok'],
      ['2027-05-11', '12:00', 2, 'too_far_ahead'],
      ['2027-03-15', '12:00', 2, 'closed'],
      ['2027-03-12', '12:15', 2, 'invalid_time'],
      ['2027-03-12', '16:00', 2, 'invalid_time'],
      ['2027-03-12', '14:00', 2, 'invalid_time'],
      ['2027-03-12', '13:30', 5, 'invalid_time'],
      ['2027-03-12', '22:00', 2, 'invalid_time'],
      // This local time does not exist: the clocks jump from 01:00 to 02:00.
      ['2027-03-28', '01:30', 2, 'invalid_time'],
    ] as const
    for (const [date, time, partySize, expected] of cases) {
      const { status, body } = await book(date, time, partySize)
      expect([date, time, body.error ?? 'ok']).toEqual([date, time, expected])
      expect(status).toBe(expected === 'ok' ? 201 : 422)
    }
  })

  test('accepts a start exactly 2 hours away', async () => {
    clock.now = instant('2027-03-10T10:00:00Z')
    expect((await book(day, '12:00')).status).toBe(201)
  })
})

describe('validation', () => {
  test('names the wrong fields without repeating their values', async () => {
    const cases: [object, string][] = [
      [{ name: '   ' }, 'name'],
      [{ name: 'x'.repeat(101) }, 'name'],
      [{ name: 'a\u0000b' }, 'name'],
      [{ name: '\u200b\u202e' }, 'name'],
      [{ email: 'secret-value' }, 'email'],
      [{ email: `${'x'.repeat(250)}@example.com` }, 'email'],
      [{ phone: 'secret-value' }, 'phone'],
      [{ phone: '1'.repeat(40) }, 'phone'],
      [{ notes: 'x'.repeat(501) }, 'notes'],
      [{ notes: 'a\u0000b' }, 'notes'],
      [{ locale: 'xx' }, 'locale'],
      [{ partySize: 9 }, 'partySize'],
      [{ partySize: '2' }, 'partySize'],
      [{ date: '2027-02-30' }, 'date'],
      [{ time: '25:00' }, 'time'],
      [{ status: 'seated' }, ''],
      [{ manageToken: undefined }, 'manageToken'],
      [{ manageToken: 'secret-value' }, 'manageToken'],
      [{ manageToken: `${'x'.repeat(42)}!` }, 'manageToken'],
      [{ manageToken: 'x'.repeat(44) }, 'manageToken'],
    ]
    for (const [extra, path] of cases) {
      const { status, body } = await book(day, '19:30', 2, extra)
      expect(status).toBe(422)
      expect(body.error).toBe('validation_error')
      expect(body.issues.map((issue: { path: string }) => issue.path)).toEqual([path])
      expect(JSON.stringify(body)).not.toContain('secret-value')
    }
    expect(await db.$count(bookings)).toBe(0)
  })

  test('answers broken requests with a code', async () => {
    const send = async (body: string, type: string) => {
      const response = await app.request('/api/bookings', {
        method: 'POST',
        headers: { 'Content-Type': type },
        body,
      })
      return [response.status, ((await response.json()) as { error: string }).error]
    }
    expect(await send('{', 'application/json')).toEqual([400, 'invalid_request'])
    expect(await send('x', 'text/plain')).toEqual([415, 'unsupported_media_type'])
    expect(await send(`"${'x'.repeat(10_000)}"`, 'application/json')).toEqual([413, 'body_too_large'])
    expect((await call('POST', '/bookings')).status).toBe(422)
  })

  test('unexpected errors reveal and log nothing personal', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    // A failed query is the risky case: its error carries the customer's details.
    await db.execute(sql`alter table bookings add constraint always_fails check (false)`)
    const { status, body } = await book(day, '19:30').finally(() =>
      db.execute(sql`alter table bookings drop constraint always_fails`),
    )
    expect(status).toBe(500)
    expect(body.error).toBe('internal_error')
    expect(log).toHaveBeenCalled()
    expect(inspect([body, log.mock.calls], { depth: null })).not.toContain('example.com')
    log.mockRestore()
  })
})

describe('manage', () => {
  test('shows the booking to the holder of the token only', async () => {
    const { body } = await book(day, '19:30')
    expect(await manage(body.manageToken)).toEqual({ status: 200, body: body.booking })

    for (const token of ['x'.repeat(43), body.booking.code, '']) {
      expect(await manage(token)).toMatchObject({ status: 404, body: { error: 'booking_not_found' } })
      expect((await change(token, { partySize: 3 })).status).toBe(404)
      expect((await cancel(token)).status).toBe(404)
    }
    expect((await call('GET', '/bookings/manage')).status).toBe(404)
  })

  test('responses are never cached', async () => {
    const response = await app.request('/api/bookings/manage')
    expect(response.headers.get('Cache-Control')).toBe('no-store')
  })

  test('changes time, party size and contact details together', async () => {
    const { body } = await book(day, '19:30', 2, { notes: 'Window seat' })
    const changed = await change(body.manageToken, {
      date: '2027-03-12',
      time: '20:00',
      partySize: 5,
      name: 'Eva Example',
      notes: null,
    })
    expect(changed).toEqual({
      status: 200,
      body: {
        ...body.booking,
        date: '2027-03-12',
        time: '20:00',
        startsAt: '2027-03-12T20:00:00Z',
        endsAt: '2027-03-12T22:00:00Z',
        changeDeadline: '2027-03-12T18:00:00Z',
        partySize: 5,
        name: 'Eva Example',
        notes: null,
      },
    })
    expect(await manage(body.manageToken)).toEqual(changed)
    expect(await tableOf(body.booking.code)).toBe(12)
  })

  test('changing only contact details keeps the table', async () => {
    await db.insert(bookings).values(row(1, ...allDay))
    const { body } = await book(day, '19:30')
    await db.delete(bookings).where(eq(bookings.tableId, 1))
    await change(body.manageToken, { phone: '+351 900 000 009', date: day, partySize: 2 })
    expect(await tableOf(body.booking.code)).toBe(2)
  })

  test('can move to a time that overlaps its own old one', async () => {
    await db.insert(bookings).values(fill(...allDay, 1, [14]))
    const { body } = await book(day, '19:30')
    const changed = await change(body.manageToken, { time: '20:00' })
    expect(changed).toMatchObject({ status: 200, body: { time: '20:00' } })
  })

  test('a failed change leaves the old booking untouched', async () => {
    const { body } = await book(day, '19:30')
    await db.insert(bookings).values(fill('2027-03-12T12:00:00Z', '2027-03-12T21:00:00Z'))
    const failed = await change(body.manageToken, { date: '2027-03-12', time: '20:00', name: 'Eva' })
    expect(failed).toMatchObject({
      status: 409,
      body: { error: 'slot_unavailable', suggestions: [{ time: '21:00' }, { time: '21:30' }] },
    })
    for (const [patch, error] of [
      [{ time: '12:15' }, 'invalid_time'],
      [{ date: '2027-03-15' }, 'closed'],
      [{ date: '2027-05-11' }, 'too_far_ahead'],
      [{ date: '2027-02-28' }, 'too_late'],
      [{}, 'validation_error'],
      [{ locale: 'en' }, 'validation_error'],
    ] as const) {
      expect(await change(body.manageToken, patch)).toMatchObject({ status: 422, body: { error } })
    }
    expect((await manage(body.manageToken)).body).toEqual(body.booking)
  })

  test('cancelling frees the table and ends the booking', async () => {
    await db.insert(bookings).values(fill(...allDay, 1, [14]))
    const { body } = await book(day, '19:30')
    expect((await book(day, '19:30')).status).toBe(409)

    expect(await cancel(body.manageToken)).toMatchObject({
      status: 200,
      body: { status: 'cancelled', canChange: false },
    })
    expect((await book(day, '19:30')).status).toBe(201)

    const refused = { status: 409, body: { error: 'booking_not_active' } }
    expect(await cancel(body.manageToken)).toMatchObject(refused)
    expect(await change(body.manageToken, { time: '12:00' })).toMatchObject(refused)
  })

  test('can be changed and cancelled until exactly 2 hours before', async () => {
    const { body } = await book(day, '19:30')
    clock.now = instant('2027-03-10T17:30:00Z')
    expect((await manage(body.manageToken)).body.canChange).toBe(true)
    expect((await change(body.manageToken, { name: 'Eva Example' })).status).toBe(200)

    clock.now = instant('2027-03-10T17:30:01Z')
    expect((await manage(body.manageToken)).body.canChange).toBe(false)
    const refused = { status: 409, body: { error: 'change_deadline_passed' } }
    expect(await change(body.manageToken, { name: 'Late Example' })).toMatchObject(refused)
    expect(await cancel(body.manageToken)).toMatchObject(refused)
    expect((await manage(body.manageToken)).body).toMatchObject({
      name: 'Eva Example',
      status: 'confirmed',
    })

    clock.now = instant('2027-03-10T17:30:00Z')
    expect((await cancel(body.manageToken)).status).toBe(200)
  })
})
