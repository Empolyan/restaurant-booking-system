import { eq, sql } from 'drizzle-orm'
import { afterAll, beforeAll, beforeEach, describe, expect, inject, test } from 'vitest'
import { createApp } from '../src/app.ts'
import { localParts } from '../src/booking/slots.ts'
import { connect } from '../src/db/client.ts'
import { bookings, tables, type Booking } from '../src/db/schema.ts'
import { resetDemo } from '../src/demo.ts'
import { followClock } from '../src/demo-clock.ts'
import { authSettings, instant, row, setupApp, signIn } from './helpers.ts'

const { db, app, clock } = setupApp()

type Call = Awaited<ReturnType<typeof signIn>>
type Shown = Pick<Booking, 'id' | 'code' | 'status' | 'tableId'> & Record<'startsAt' | 'endsAt', string>
// A reset ends the sessions of the demo, but not those of staff.
let staff: Call
beforeAll(async () => {
  staff = await signIn(app, 'staff')
})

const saturday = '2027-03-13'
const at = (time: string, date = saturday) => instant(`${date}T${time}:00Z`)
const resetAt = (now: Temporal.Instant) => resetDemo(db, now, { visitorsToo: true })

async function dayAt(now: Temporal.Instant, date = saturday, as = staff): Promise<Shown[]> {
  clock.now = now
  const { status, body } = await as('GET', `/staff/day?date=${date}`)
  expect(status).toBe(200)
  return body.bookings
}
const statusesOf = (list: Pick<Booking, 'code' | 'status'>[]) =>
  Object.fromEntries(list.map(({ code, status }) => [code, status]))
const stored = async (date = saturday) =>
  (await db.select().from(bookings)).filter(({ startsAt }) => localParts(startsAt).date === date)
const only = (list: Shown[], status: Booking['status']) => list.filter((it) => it.status === status)

const minutesSince = (now: Temporal.Instant, start: string) =>
  now.since(instant(start)).total('minutes')
/** The two that the dashboard shows in ochre. */
const isLate = (now: Temporal.Instant) => (it: Shown) =>
  it.status === 'confirmed' && minutesSince(now, it.startsAt) >= 10
const isOver = (now: Temporal.Instant) => (it: Shown) =>
  it.status === 'seated' && minutesSince(now, it.endsAt) >= 0

const dinner = ['2027-03-13T19:00:00Z', '2027-03-13T20:30:00Z'] as const
const nextDinner = ['2027-03-13T20:30:00Z', '2027-03-13T22:00:00Z'] as const
/** Invented, with guests who come and go at these times. */
const visit = (
  tableId: number,
  [startsAt, endsAt]: readonly [string, string],
  arrives: string | null,
  leaves: string,
) =>
  row(tableId, startsAt, endsAt, {
    invented: true,
    arrivesAt: arrives === null ? null : at(arrives),
    leavesAt: at(leaves),
  })

test('guests come, stay and leave at their time, or never come', async () => {
  await db.insert(bookings).values([
    visit(1, dinner, '18:57', '20:24'),
    visit(2, dinner, '19:15', '20:50'),
    visit(3, dinner, null, '19:30'),
    // Back to back, and the first party stays longer.
    visit(4, dinner, '19:00', '20:45'),
    visit(4, nextDinner, '20:28', '21:50'),
    visit(5, nextDinner, '20:28', '21:50'),
  ])
  const statusesAt = async (time: string) => (await dayAt(at(time))).map(({ status }) => status)
  const [soon, here, gone, never] = ['confirmed', 'seated', 'completed', 'no_show']
  expect(await statusesAt('18:56')).toEqual([soon, soon, soon, soon, soon, soon])
  expect(await statusesAt('18:57')).toEqual([here, soon, soon, soon, soon, soon])
  expect(await statusesAt('19:15')).toEqual([here, here, soon, here, soon, soon])
  expect(await statusesAt('19:30')).toEqual([here, here, never, here, soon, soon])
  expect(await statusesAt('20:28')).toEqual([gone, here, never, here, soon, here])
  expect(await statusesAt('20:45')).toEqual([gone, here, never, gone, here, here])
  expect(await statusesAt('21:50')).toEqual([gone, gone, never, gone, gone, gone])
  expect(statusesOf(await stored())).toEqual(statusesOf(await dayAt(at('21:50'))))
})

describe('an evening', () => {
  const steps = Array.from({ length: 59 }, (_, i) => at('18:50').add({ minutes: 5 * i }))

  test('looks the same to someone who watched it as after a reset in the middle', async () => {
    await resetAt(at('04:00'))
    const watched = new Map<string, object>()
    for (const now of steps) watched.set(now.toString(), statusesOf(await dayAt(now)))

    for (const time of ['19:30', '20:15', '21:00', '21:50', '22:40']) {
      await resetAt(at(time))
      expect([time, statusesOf(await stored())]).toEqual([time, watched.get(at(time).toString())])
      // Neither does the first look after hours without any.
      await resetAt(at('04:00'))
      expect(statusesOf(await dayAt(at(time)))).toEqual(watched.get(at(time).toString()))
      expect(statusesOf(await stored())).toEqual(watched.get(at(time).toString()))
    }
  })

  test('has guests who come and go, one party at a table, and only goes forward', async () => {
    await resetAt(at('04:00'))
    const order = ['confirmed', 'seated', 'completed', 'no_show']
    let before = await dayAt(at('18:00'))
    for (const now of steps) {
      const day = await dayAt(now)
      const seated = only(day, 'seated').map(({ tableId }) => tableId)
      expect(new Set(seated).size).toBe(seated.length)
      for (const [i, { status }] of day.entries()) {
        const earlier = before[i]?.status ?? ''
        if (status === 'cancelled') expect(earlier).toBe('cancelled')
        else expect(order.indexOf(status)).toBeGreaterThanOrEqual(order.indexOf(earlier))
        if (status === 'completed') expect(earlier).not.toBe('no_show')
        if (status === 'no_show') expect(earlier).not.toBe('seated')
      }
      before = day
    }
    expect(only(before, 'confirmed')).toEqual([])
    expect(only(before, 'seated')).toEqual([])
    expect(only(before, 'completed').length).toBeGreaterThan(20)
  })

  test('is busy, with a few tables that need attention, on any Saturday', async () => {
    const attention: number[] = []
    for (const date of ['2027-03-06', '2027-03-13', '2027-03-20', '2027-04-10', '2027-04-17']) {
      const summer = date > '2027-03-28' ? 1 : 0
      await resetAt(at('04:00', date))
      for (const time of ['20:15', '20:45', '21:00', '21:15', '21:45']) {
        const now = at(time, date).subtract({ hours: summer })
        const day = await dayAt(now, date)
        const taken = only(day, 'seated').length
        expect(taken).toBeGreaterThanOrEqual(4)
        expect(taken).toBeLessThanOrEqual(13)
        attention.push(day.filter(isLate(now)).length + day.filter(isOver(now)).length)
      }
    }
    const average = attention.reduce((sum, count) => sum + count, 0) / attention.length
    expect(average).toBeGreaterThanOrEqual(1)
    expect(average).toBeLessThanOrEqual(2.5)
    expect(Math.max(...attention)).toBeLessThanOrEqual(5)
  })
})

test('a day that nobody looked at is over when someone does', async () => {
  await resetAt(at('04:00'))
  const day = await dayAt(at('10:00', '2027-03-14'))
  expect(only(day, 'confirmed')).toEqual([])
  expect(only(day, 'seated')).toEqual([])
  expect(only(day, 'completed').length).toBeGreaterThan(20)
  expect(statusesOf(await stored())).toEqual(statusesOf(day))
})

test('the days ahead stay as they are', async () => {
  await resetAt(at('04:00'))
  const day = await dayAt(at('21:00'), '2027-03-14')
  expect(only(day, 'confirmed').length).toBeGreaterThan(15)
  expect(only(day, 'confirmed').length + only(day, 'cancelled').length).toBe(day.length)
})

describe('a booking that someone has touched', () => {
  const change = (id: number | undefined, body: object, as = staff) =>
    as('PATCH', `/staff/bookings/${id}`, body)
  const setStatus = (id: number | undefined, status: string) =>
    staff('POST', `/staff/bookings/${id}/status`, { status })

  test('no longer follows the clock', async () => {
    const rows = [1, 2, 3, 4, 5].map((table) => visit(table, dinner, '19:00', '20:25'))
    await db.insert(bookings).values(rows)
    const day = await dayAt(at('18:00'))
    const idAt = (tableId: number) => day.find((it) => it.tableId === tableId)?.id
    const answers = [
      await setStatus(idAt(1), 'seated'),
      await setStatus(idAt(2), 'cancelled'),
      await change(idAt(3), { tableId: 6 }),
      await change(idAt(4), { notes: 'Window seat' }),
    ]
    expect(answers.map(({ status }) => status)).toEqual([200, 200, 200, 200])
    // Taking a click back does not make it follow the clock again.
    await setStatus(idAt(1), 'confirmed')

    const later = await dayAt(at('23:55'))
    expect(later.map(({ tableId, status }) => [tableId, status])).toEqual([
      [1, 'confirmed'],
      [2, 'cancelled'],
      [4, 'confirmed'],
      [5, 'completed'],
      [6, 'confirmed'],
    ])
  })

  test('such as one of a visitor, never did', async () => {
    await db.insert(bookings).values(row(1, ...dinner))
    expect((await dayAt(at('23:55')))[0]?.status).toBe('confirmed')
  })

  test('keeps its table, and the next party waits for it', async () => {
    await db
      .insert(bookings)
      .values([
        row(1, ...dinner, { status: 'seated' }),
        visit(1, nextDinner, '20:28', '21:55'),
      ])
    const [first] = await dayAt(at('19:30'))
    const statusesAt = async (time: string) => (await dayAt(at(time))).map(({ status }) => status)
    expect(await statusesAt('21:20')).toEqual(['seated', 'confirmed'])
    await setStatus(first?.id, 'completed')
    expect(await statusesAt('21:20')).toEqual(['completed', 'seated'])
    // Whoever sits stays seated, also when someone puts the others back at the table.
    await db.update(bookings).set({ status: 'seated' }).where(eq(bookings.id, first?.id ?? 0))
    expect(await statusesAt('21:21')).toEqual(['seated', 'seated'])
  })
})

describe('many at the same time', () => {
  // One app and pool per colleague, as if every request reached another server.
  const servers = Array.from({ length: 10 }, () => connect(inject('databaseUrl')))
  const apps = servers.map((server) => createApp(server.db, authSettings, () => clock.now))
  let colleagues: Call[]
  beforeAll(async () => {
    colleagues = await Promise.all(apps.map((app) => signIn(app, 'staff')))
  })
  afterAll(() => Promise.all(servers.map((server) => server.close())))
  beforeEach(() => resetAt(at('04:00')))

  test('see the same day, and it is written once', async () => {
    const days = await Promise.all(colleagues.map((as) => dayAt(at('21:00'), saturday, as)))
    expect(only(days[0] ?? [], 'seated').length).toBeGreaterThan(3)
    for (const day of days) expect(statusesOf(day)).toEqual(statusesOf(days[0] ?? []))
    expect(statusesOf(await stored())).toEqual(statusesOf(days[0] ?? []))
  })

  test('nothing is written when nothing is due', async () => {
    await dayAt(at('21:00'))
    const versions = () =>
      db.execute(sql`select id, xmin::text, xmax::text from bookings order by id`)
    const before = (await versions()).rows
    await Promise.all(colleagues.map((as) => dayAt(at('21:00'), saturday, as)))
    expect((await versions()).rows).toEqual(before)
  })

  test('nobody waits for someone who is changing a booking or taking a table', async () => {
    let day: Shown[] = []
    await db.transaction(async (tx) => {
      const [first] = await tx.select().from(bookings).where(eq(bookings.tableId, 7)).for('update')
      expect(first).toBeDefined()
      await tx.select().from(tables).where(eq(tables.id, 8)).for('no key update')
      day = await dayAt(at('21:00'))
    })
    // What was left out is written at the next look, and showed the right status all along.
    expect(statusesOf(await stored())).not.toEqual(statusesOf(day))
    expect(statusesOf(await dayAt(at('21:00')))).toEqual(statusesOf(day))
    expect(statusesOf(await stored())).toEqual(statusesOf(day))
  })

  test('a change between reading the day and writing it is kept', async () => {
    const read = (await stored()).filter(({ status }) => status === 'confirmed')
    const [changed, finished] = read
    clock.now = at('10:00')
    const answer = await staff('PATCH', `/staff/bookings/${changed?.id}`, { partySize: 1 })
    expect(answer.status).toBe(200)
    // By someone whose clock is a little ahead.
    const isFinished = eq(bookings.id, finished?.id ?? 0)
    await db.update(bookings).set({ status: 'no_show' }).where(isFinished)

    await followClock(db, read, at('23:55'))
    const after = new Map((await stored()).map(({ id, status }) => [id, status]))
    expect(read.map(({ id }) => after.get(id)).slice(0, 2)).toEqual(['confirmed', 'no_show'])
    expect([...after.values()].filter((status) => status === 'completed').length).toBeGreaterThan(20)
  })

  test('looking, booking, changing and a reset never fail', async () => {
    clock.now = at('20:20')
    const evening = (await stored()).filter(({ startsAt }) => startsAt.toString() >= dinner[0])
    const results = await Promise.all(
      colleagues.flatMap((as, i) => {
        const id = evening[i]?.id
        const wish = { date: saturday, time: '21:00', partySize: 2, name: 'Ana Example' }
        return [
          as('GET', `/staff/day?date=${saturday}`),
          as('POST', '/staff/bookings', wish),
          as('POST', `/staff/bookings/${id}/status`, { status: 'seated' }),
          as('PATCH', `/staff/bookings/${id}`, { partySize: 1 }),
          as('GET', `/staff/day?date=${saturday}`),
          ...(i === 4 ? [resetAt(at('20:20')).then(() => ({ status: 200 }))] : []),
        ]
      }),
    )
    const failed = results.filter(({ status }) => ![200, 201, 404, 409].includes(status))
    expect(failed).toEqual([])
  })
})

