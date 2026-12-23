import { and, asc, eq, gte, lt } from 'drizzle-orm'
import {
  applyChange,
  insertBooking,
  lockBooking,
  type BookingChange,
  type NewBooking,
} from '../booking/bookings.ts'
import { keepOnTable, lockTable, updateBooking } from '../booking/placement.ts'
import { isClosed, staffLimits, toLocal } from '../booking/slots.ts'
import { allowedStatuses, isActive } from '../booking/statuses.ts'
import { config } from '../config.ts'
import type { Database } from '../db/client.ts'
import { bookings, tables, type Booking } from '../db/schema.ts'
import { followClock } from '../demo-clock.ts'
import { ApiError } from '../errors.ts'
import { isContactHidden, type Role } from './view.ts'

/** Everything that the screens of one day show. */
export async function loadDay(db: Database, date: string, now: Temporal.Instant) {
  const day = Temporal.PlainDate.from(date)
  const midnight = (on: Temporal.PlainDate) => on.toZonedDateTime(config.timezone).toInstant()

  const stored = await db
    .select()
    .from(bookings)
    .where(
      and(
        gte(bookings.startsAt, midnight(day)),
        lt(bookings.startsAt, midnight(day.add({ days: 1 }))),
      ),
    )
    .orderBy(asc(bookings.startsAt), asc(bookings.tableId), asc(bookings.id))
  const found = await followClock(db, stored, now)
  const expected = found.filter(({ status }) => status !== 'cancelled' && status !== 'no_show')
  const seated = found.filter(({ status }) => status === 'seated')
  const countTables = (list: Booking[]) => new Set(list.map(({ tableId }) => tableId)).size

  const closed = isClosed(day)
  const isToday = toLocal(now).toPlainDate().equals(day)
  return {
    date,
    closed,
    services: closed ? [] : config.services,
    tables: await db.select().from(tables).orderBy(asc(tables.id)),
    bookings: found,
    totals: {
      bookings: expected.length,
      guests: expected.reduce((sum, { partySize }) => sum + partySize, 0),
      tables: countTables(expected),
      occupiedNow: isToday ? countTables(seated) : null,
    },
  }
}

export const createStaffBooking = (
  db: Database,
  input: Omit<NewBooking, 'locale'>,
  now: Temporal.Instant,
  visitor: string | undefined,
) => insertBooking(db, { ...input, locale: 'pt' }, staffLimits(now), visitor)

export function changeStaffBooking(
  db: Database,
  id: number,
  change: BookingChange,
  role: Role,
  now: Temporal.Instant,
) {
  return db.transaction(async (tx) => {
    const booking = await lockBooking(tx, eq(bookings.id, id))
    if (!isActive(booking.status)) throw new ApiError('booking_not_active')
    // Not even the right ones, or the answer would tell whether a guess is right.
    const { name, email, phone, notes } = change
    const hasContact = [name, email, phone, notes].some((value) => value !== undefined)
    if (hasContact && isContactHidden(booking, role)) throw new ApiError('contact_hidden')
    const rules = { limits: staffLimits(now), preferredTableId: booking.tableId }
    return applyChange(tx, booking, change, rules)
  })
}

export function changeStatus(
  db: Database,
  id: number,
  status: Booking['status'],
  now: Temporal.Instant,
) {
  return db.transaction(async (tx) => {
    const booking = await lockBooking(tx, eq(bookings.id, id))
    if (!allowedStatuses(booking, now).includes(status)) throw new ApiError('status_not_allowed')
    if (status === 'seated' && !isActive(booking.status)) await refuseSecondParty(tx, booking)
    return isActive(status)
      ? keepOnTable(tx, booking, { status })
      : updateBooking(tx, booking, { status })
  })
}

/** Parties come early and leave late, so the times of the bookings do not tell who sits there. */
async function refuseSecondParty(tx: Database, { tableId, startsAt }: Booking) {
  await lockTable(tx, tableId)
  const midnight = toLocal(startsAt).startOfDay()
  const [other] = await tx
    .select()
    .from(bookings)
    .where(
      and(
        eq(bookings.tableId, tableId),
        eq(bookings.status, 'seated'),
        gte(bookings.startsAt, midnight.toInstant()),
        lt(bookings.startsAt, midnight.add({ days: 1 }).toInstant()),
      ),
    )
    .limit(1)
  if (other) throw new ApiError('table_taken')
}
