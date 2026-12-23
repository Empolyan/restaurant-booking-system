import { createHash } from 'node:crypto'
import { and, asc, eq, inArray } from 'drizzle-orm'
import { activeStatuses, isActive } from './booking/statuses.ts'
import type { Database } from './db/client.ts'
import { bookings, tables, type Booking } from './db/schema.ts'

/** Always the same numbers for the same seed. */
export function randomFrom(seed: string) {
  let count = 0
  return () => {
    count += 1
    return createHash('sha256').update(`${seed} ${count}`).digest().readUInt32BE() / 2 ** 32
  }
}

type Visit = Pick<
  Booking,
  'code' | 'tableId' | 'startsAt' | 'endsAt' | 'status' | 'followsClock'
>

/**
 * What the guests of an invented booking have done by now. The code of the booking
 * decides when they come and go, in minutes from the planned time. More of them are
 * late or stay on than in real life, so that a busy evening has a table or two that
 * need attention.
 */
function statusByClock({ code, startsAt, endsAt }: Visit, now: Temporal.Instant) {
  const random = randomFrom(code)
  const isPast = (planned: Temporal.Instant, from: number, to: number) => {
    const minutes = from + random() * (to - from)
    return Temporal.Instant.compare(now, planned.add({ seconds: Math.round(minutes * 60) })) >= 0
  }

  const chance = random()
  // Nobody came, and after a while someone notes that.
  if (chance < 0.06) return isPast(startsAt, 25, 35) ? 'no_show' : 'confirmed'
  const hasCome = chance < 0.33 ? isPast(startsAt, 10, 22) : isPast(startsAt, -5, 8)
  const hasLeft = random() < 0.37 ? isPast(endsAt, 5, 35) : isPast(endsAt, -15, -2)
  if (hasLeft) return 'completed'
  return hasCome ? 'seated' : 'confirmed'
}

/**
 * The bookings of a day, in order of time, as they stand now. Those that follow the
 * clock only ever go forward, and wait while someone else is still at their table.
 */
export function catchUp<T extends Visit>(day: T[], now: Temporal.Instant): T[] {
  const taken = new Set(
    day
      .filter(({ status, followsClock }) => status === 'seated' && !followsClock)
      .map(({ tableId }) => tableId),
  )
  return day.map((booking) => {
    if (!booking.followsClock || !isActive(booking.status)) return booking
    const status = statusByClock(booking, now)
    if (status === 'confirmed') return booking
    if (status === 'seated') {
      if (taken.has(booking.tableId)) return booking
      taken.add(booking.tableId)
    }
    return status === booking.status ? booking : { ...booking, status }
  })
}

/** Like `catchUp`, and writes what has changed since someone last looked. */
export async function followClock(db: Database, day: Booking[], now: Temporal.Instant) {
  const current = catchUp(day, now)
  const due = current.filter((booking) => !day.includes(booking))
  if (due.length > 0) await save(db, due)
  return current
}

/**
 * Waits for nobody. What someone else is writing at this moment is skipped, and
 * whoever looks next finds it due again.
 */
function save(db: Database, due: Booking[]) {
  return db.transaction(async (tx) => {
    const untouched = await tx
      .select({ id: bookings.id })
      .from(bookings)
      .where(
        and(
          inArray(bookings.id, idsOf(due)),
          eq(bookings.followsClock, true),
          inArray(bookings.status, activeStatuses),
        ),
      )
      .orderBy(asc(bookings.id))
      .for('update', { skipLocked: true })
    const locked = new Set(idsOf(untouched))
    const own = due.filter(({ id }) => locked.has(id))

    // Like every write that puts a booking on a table.
    const arriving = own.filter(({ status }) => status === 'seated')
    const ready = await tx
      .select({ id: tables.id })
      .from(tables)
      .where(inArray(tables.id, arriving.map(({ tableId }) => tableId)))
      .orderBy(asc(tables.id))
      .for('no key update', { skipLocked: true })
    const readyTables = new Set(idsOf(ready))

    const changes = {
      completed: own.filter(({ status }) => status === 'completed'),
      no_show: own.filter(({ status }) => status === 'no_show'),
      seated: arriving.filter(({ tableId }) => readyTables.has(tableId)),
    }
    for (const status of ['completed', 'no_show', 'seated'] as const) {
      const ids = idsOf(changes[status])
      if (ids.length > 0) {
        await tx.update(bookings).set({ status }).where(inArray(bookings.id, ids))
      }
    }
  })
}

const idsOf = (list: { id: number }[]) => list.map(({ id }) => id)
