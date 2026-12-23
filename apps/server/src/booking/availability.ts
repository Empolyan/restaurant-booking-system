import { and, asc, eq, gte, inArray, lte, ne, or, sql } from 'drizzle-orm'
import { config } from '../config.ts'
import type { Database } from '../db/client.ts'
import { bookings, tables } from '../db/schema.ts'
import { dateProblem, slotsOn, startsInTime, toLocal, type Limits, type Slot } from './slots.ts'
import { activeStatuses } from './statuses.ts'

type Range = Pick<Slot, 'startsAt' | 'endsAt'>

export const overlaps = (a: Range, b: Range) =>
  Temporal.Instant.compare(a.startsAt, b.endsAt) < 0 &&
  Temporal.Instant.compare(b.startsAt, a.endsAt) < 0

/**
 * Returns a function that lists the free tables for a slot within `range`,
 * smallest first and then by number. A booking that is being changed does not
 * stand in its own way, so its id can be ignored.
 *
 * Guests who stay past their time today still have their table, which the
 * constraint cannot know.
 */
export async function loadFreeTables(
  db: Database,
  partySize: number,
  range: Range,
  now: Temporal.Instant,
  ignoredBookingId?: number,
) {
  const suitable = await db
    .select()
    .from(tables)
    .where(gte(tables.seats, partySize))
    .orderBy(asc(tables.seats), asc(tables.id))

  const stayingLonger = and(
    eq(bookings.status, 'seated'),
    gte(bookings.startsAt, toLocal(now).startOfDay().toInstant()),
    lte(bookings.endsAt, now),
  )
  const found = await db
    .select({
      tableId: bookings.tableId,
      startsAt: bookings.startsAt,
      endsAt: bookings.endsAt,
      staysLonger: sql<boolean>`${stayingLonger}`,
    })
    .from(bookings)
    .where(
      and(
        inArray(bookings.status, activeStatuses),
        or(
          // The same range expression as the exclusion constraint, so its index is used.
          sql`tstzrange(${bookings.startsAt}, ${bookings.endsAt}, '[)')
            && tstzrange(${range.startsAt.toString()}, ${range.endsAt.toString()}, '[)')`,
          stayingLonger,
        ),
        ignoredBookingId === undefined ? undefined : ne(bookings.id, ignoredBookingId),
      ),
    )

  const taken = found.map(({ staysLonger, ...other }) =>
    staysLonger ? { ...other, endsAt: now.add({ nanoseconds: 1 }) } : other,
  )

  return (slot: Range) =>
    suitable.filter(
      (table) => !taken.some((other) => other.tableId === table.id && overlaps(other, slot)),
    )
}

interface AvailableSlots {
  slots: Slot[]
  /** Why there are no slots. */
  reason?: 'closed' | 'too_late' | 'too_far_ahead' | 'fully_booked'
}

export async function findAvailability(
  db: Database,
  date: string,
  partySize: number,
  limits: Limits,
  ignoredBookingId?: number,
): Promise<AvailableSlots> {
  const problem = dateProblem(date, limits)
  if (problem) return { slots: [], reason: problem }

  const slots = slotsOn(date, partySize).filter((slot) => startsInTime(slot, limits))
  const [first, last] = [slots.at(0), slots.at(-1)]
  if (!first || !last) return { slots: [], reason: 'too_late' }

  const range = { startsAt: first.startsAt, endsAt: last.endsAt }
  const freeTables = await loadFreeTables(db, partySize, range, limits.now, ignoredBookingId)
  const free = slots.filter((slot) => freeTables(slot).length > 0)
  return free.length > 0 ? { slots: free } : { slots: [], reason: 'fully_booked' }
}

/** The free times nearest to a slot on the same day, in order of time. */
export async function suggestSlots(
  db: Database,
  date: string,
  wanted: Slot,
  partySize: number,
  limits: Limits,
  ignoredBookingId?: number,
) {
  const { slots } = await findAvailability(db, date, partySize, limits, ignoredBookingId)
  const distance = (slot: Slot) =>
    Math.abs(slot.startsAt.epochMilliseconds - wanted.startsAt.epochMilliseconds)
  return slots
    .toSorted((a, b) => distance(a) - distance(b))
    .slice(0, config.maxSuggestions)
    .toSorted((a, b) => Temporal.Instant.compare(a.startsAt, b.startsAt))
}
