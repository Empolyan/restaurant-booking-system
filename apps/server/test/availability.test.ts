import { describe, expect, test } from 'vitest'
import { bookings } from '../src/db/schema.ts'
import { fill, instant, row, setupApp } from './helpers.ts'

const { db, clock, call, availability, times, book } = setupApp()

const lunch90 = ['12:00', '12:30', '13:00', '13:30']
const dinner90 = ['19:00', '19:30', '20:00', '20:30', '21:00', '21:30']
const lunch120 = ['12:00', '12:30', '13:00']
const dinner120 = ['19:00', '19:30', '20:00', '20:30', '21:00']

describe('opening hours', () => {
  test('up to 4 people stay 90 minutes and leave by closing time', async () => {
    expect(await times('2027-03-10', 1)).toEqual([...lunch90, ...dinner90])
    expect(await times('2027-03-10', 4)).toEqual([...lunch90, ...dinner90])
  })

  test('from 5 people the stay is 120 minutes', async () => {
    expect(await times('2027-03-10', 5)).toEqual([...lunch120, ...dinner120])
    expect(await times('2027-03-10', 8)).toEqual([...lunch120, ...dinner120])
  })

  test('Mondays are closed', async () => {
    expect(await availability('2027-03-08')).toEqual({
      date: '2027-03-08',
      partySize: 2,
      slots: [],
      reason: 'closed',
    })
  })
})

describe('daylight saving time', () => {
  const startsAt = async (date: string, time: string) =>
    (await availability(date)).slots.find((slot: { time: string }) => slot.time === time).startsAt

  test('clocks go forward on 28 March 2027', async () => {
    expect(await startsAt('2027-03-27', '19:30')).toBe('2027-03-27T19:30:00Z')
    expect(await startsAt('2027-03-28', '12:00')).toBe('2027-03-28T11:00:00Z')
    expect(await startsAt('2027-03-28', '19:30')).toBe('2027-03-28T18:30:00Z')
    expect(await times('2027-03-28')).toEqual([...lunch90, ...dinner90])
  })

  test('clocks go back on 31 October 2027', async () => {
    clock.now = instant('2027-10-20T10:00:00Z')
    expect(await startsAt('2027-10-30', '19:30')).toBe('2027-10-30T18:30:00Z')
    expect(await startsAt('2027-10-31', '12:00')).toBe('2027-10-31T12:00:00Z')
    expect(await startsAt('2027-10-31', '19:30')).toBe('2027-10-31T19:30:00Z')
    expect(await times('2027-10-31')).toEqual([...lunch90, ...dinner90])
  })

  test('notice is counted in real hours across the change', async () => {
    // 00:30 in winter time. Lunch at 12:00 summer time is 10.5 hours away, not 11.5.
    clock.now = instant('2027-03-28T00:30:00Z')
    expect((await times('2027-03-28'))[0]).toBe('12:00')
    clock.now = instant('2027-03-28T09:00:01Z')
    expect((await times('2027-03-28'))[0]).toBe('12:30')
  })
})

describe('booking window', () => {
  test('a slot exactly 2 hours away is offered, a second later it is not', async () => {
    clock.now = instant('2027-03-10T10:00:00Z')
    expect((await times('2027-03-10'))[0]).toBe('12:00')
    clock.now = instant('2027-03-10T10:00:01Z')
    expect((await times('2027-03-10'))[0]).toBe('12:30')
  })

  test('past dates and days with no time left are too late', async () => {
    clock.now = instant('2027-03-10T19:30:01Z')
    expect(await availability('2027-03-10')).toMatchObject({ slots: [], reason: 'too_late' })
    expect(await availability('2027-03-09')).toMatchObject({ slots: [], reason: 'too_late' })
  })

  test('the whole 60th day is bookable and the 61st is not', async () => {
    expect(await times('2027-04-30')).toEqual([...lunch90, ...dinner90])
    expect(await availability('2027-05-01')).toMatchObject({ slots: [], reason: 'too_far_ahead' })
  })

  test('the window follows the date in Lisbon, not in UTC', async () => {
    // Already 2 May in Lisbon, so the 60th day is 1 July.
    clock.now = instant('2027-05-01T23:30:00Z')
    expect(await times('2027-07-01')).toEqual([...lunch90, ...dinner90])
    expect((await availability('2027-07-02')).reason).toBe('too_far_ahead')
  })
})

describe('occupied tables', () => {
  test('hides only the times that overlap', async () => {
    await db.insert(bookings).values(fill('2027-03-10T20:30:00Z', '2027-03-10T22:00:00Z'))
    expect(await times('2027-03-10')).toEqual([...lunch90, '19:00'])
  })

  test('says when a day is fully booked', async () => {
    await db.insert(bookings).values(fill('2027-03-10T12:00:00Z', '2027-03-10T23:00:00Z'))
    expect(await availability('2027-03-10')).toMatchObject({ slots: [], reason: 'fully_booked' })
  })

  test('a free table that is too small does not help', async () => {
    await db.insert(bookings).values(fill('2027-03-10T12:00:00Z', '2027-03-10T23:00:00Z', 6))
    expect(await times('2027-03-10', 5)).toEqual([])
    expect(await times('2027-03-10', 4)).toEqual([...lunch90, ...dinner90])
  })

  test('only confirmed and seated bookings occupy a table', async () => {
    const range = ['2027-03-10T12:00:00Z', '2027-03-10T23:00:00Z'] as const
    await db.insert(bookings).values(fill(...range, 1, [14]))
    for (const status of ['cancelled', 'completed', 'no_show'] as const) {
      await db.insert(bookings).values(row(14, ...range, { status }))
    }
    expect(await times('2027-03-10')).toEqual([...lunch90, ...dinner90])
    await db.insert(bookings).values(row(14, ...range, { status: 'seated' }))
    expect(await times('2027-03-10')).toEqual([])
  })
})

test('rejects invalid queries', async () => {
  for (const query of [
    '',
    '?date=2027-03-10',
    '?date=2027-02-30&partySize=2',
    '?date=10-03-2027&partySize=2',
    '?date=2027-03-10&partySize=0',
    '?date=2027-03-10&partySize=9',
    '?date=2027-03-10&partySize=2.5',
  ]) {
    const { status, body } = await call('GET', `/availability${query}`)
    expect(status, query).toBe(422)
    expect(body.error).toBe('validation_error')
  }
})

test('config describes the rules', async () => {
  const { status, body } = await call('GET', '/config')
  expect(status).toBe(200)
  expect(body).toMatchObject({
    timezone: 'Europe/Lisbon',
    partySize: { min: 1, max: 8 },
    closedWeekdays: [1],
    services: [
      { name: 'lunch', opens: '12:00', closes: '15:00' },
      { name: 'dinner', opens: '19:00', closes: '23:00' },
    ],
    bookingWindow: {
      minNoticeHours: 2,
      maxDaysAhead: 60,
      firstDate: '2027-03-01',
      lastDate: '2027-04-30',
    },
    changeNoticeHours: 2,
  })
})

test("a customer's own booking does not hide times they could move to", async () => {
  await db.insert(bookings).values(fill('2027-03-10T19:00:00Z', '2027-03-10T23:00:00Z', 1, [14]))
  const { body } = await book('2027-03-10', '19:30')
  const path = '/availability?date=2027-03-10&partySize=2'
  const timesFor = async (token?: string) =>
    (await call('GET', path, undefined, token)).body.slots.map((slot: { time: string }) => slot.time)

  expect(await timesFor()).not.toContain('20:00')
  expect(await timesFor(body.manageToken)).toContain('20:00')
  expect(await call('GET', path, undefined, 'unknown')).toMatchObject({
    status: 404,
    body: { error: 'booking_not_found' },
  })
})
