import { createHash, randomInt } from 'node:crypto'
import { DrizzleQueryError, eq } from 'drizzle-orm'
import pg from 'pg'
import { config } from '../config.ts'
import type { Database } from '../db/client.ts'
import { bookings, tables, type Booking } from '../db/schema.ts'
import { ApiError } from '../errors.ts'
import { loadFreeTables, suggestSlots } from './availability.ts'
import { dateProblem, hasEnoughNotice, localParts, slotsOn, type Slot } from './slots.ts'

interface Contact {
  name: string
  email: string
  phone: string
  notes?: string | null | undefined
}

interface Wish {
  date: string
  time: string
  partySize: number
}

export type NewBooking = Wish & Contact & Pick<Booking, 'locale'> & { manageToken: string }
export type BookingChange = { [K in keyof (Wish & Contact)]?: (Wish & Contact)[K] | undefined }

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex')

/** Without letters and digits that look alike. Long enough that collisions do not matter. */
function randomCode() {
  const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
  return Array.from({ length: 8 }, () => alphabet[randomInt(alphabet.length)]).join('')
}

/**
 * Books once per token, because a visitor who got no answer tries again. Then
 * the first booking counts, whatever the second request asks for.
 */
export async function createBooking(db: Database, input: NewBooking, now: Temporal.Instant) {
  const earlier = await findBooking(db, input.manageToken)
  if (earlier) return { booking: earlier, isNew: false }
  try {
    return { booking: await insertBooking(db, input, now), isNew: true }
  } catch (error) {
    // The same request may have arrived twice at the same time.
    const twin = await findBooking(db, input.manageToken)
    if (twin) return { booking: twin, isNew: false }
    throw error
  }
}

function insertBooking(db: Database, input: NewBooking, now: Temporal.Instant) {
  const { date, time, partySize, name, email, phone, notes, locale, manageToken } = input
  return placeOnTable(db, { date, time, partySize }, now, async (tx, placement) => {
    const [created] = await tx
      .insert(bookings)
      .values({
        ...placement,
        code: randomCode(),
        tokenHash: hashToken(manageToken),
        name,
        email,
        phone,
        notes: notes || null,
        locale,
      })
      .returning()
    return created
  })
}

async function findBooking(db: Database, token: string) {
  const [booking] = await db.select().from(bookings).where(eq(bookings.tokenHash, hashToken(token)))
  return booking
}

export async function getBooking(db: Database, token: string) {
  const booking = await findBooking(db, token)
  if (!booking) throw new ApiError('booking_not_found')
  return booking
}

export function changeBooking(
  db: Database,
  token: string,
  change: BookingChange,
  now: Temporal.Instant,
) {
  return db.transaction(async (tx) => {
    const booking = await lockChangeableBooking(tx, token, now)
    const current = { ...localParts(booking.startsAt), partySize: booking.partySize }
    const wish = {
      date: change.date ?? current.date,
      time: change.time ?? current.time,
      partySize: change.partySize ?? current.partySize,
    }
    const contact = {
      name: change.name ?? booking.name,
      email: change.email ?? booking.email,
      phone: change.phone ?? booking.phone,
      notes: change.notes === undefined ? booking.notes : change.notes || null,
    }
    const update = async (on: Database, values: Partial<Booking>) => {
      const [updated] = await on
        .update(bookings)
        .set(values)
        .where(eq(bookings.id, booking.id))
        .returning()
      return updated
    }

    const sameTable =
      wish.date === current.date &&
      wish.time === current.time &&
      wish.partySize === current.partySize
    if (sameTable) return found(await update(tx, contact))

    return placeOnTable(
      tx,
      wish,
      now,
      (attempt, placement) => update(attempt, { ...contact, ...placement }),
      booking.id,
    )
  })
}

export function cancelBooking(db: Database, token: string, now: Temporal.Instant) {
  return db.transaction(async (tx) => {
    const booking = await lockChangeableBooking(tx, token, now)
    const [cancelled] = await tx
      .update(bookings)
      .set({ status: 'cancelled' })
      .where(eq(bookings.id, booking.id))
      .returning()
    return found(cancelled)
  })
}

export const changeDeadline = (booking: Booking) =>
  booking.startsAt.subtract({ hours: config.changeNoticeHours })

export const canChange = (booking: Booking, now: Temporal.Instant) =>
  booking.status === 'confirmed' && Temporal.Instant.compare(now, changeDeadline(booking)) <= 0

/** Locks the row, so that two changes of one booking happen one after the other. */
async function lockChangeableBooking(tx: Database, token: string, now: Temporal.Instant) {
  const [booking] = await tx
    .select()
    .from(bookings)
    .where(eq(bookings.tokenHash, hashToken(token)))
    .for('update')
  if (!booking) throw new ApiError('booking_not_found')
  if (booking.status !== 'confirmed') throw new ApiError('booking_not_active')
  if (!canChange(booking, now)) throw new ApiError('change_deadline_passed')
  return booking
}

type Placement = Pick<Booking, 'tableId' | 'startsAt' | 'endsAt' | 'partySize'>

/**
 * Writes a booking on the smallest free table. The list of free tables may be
 * out of date by the time of writing. Then PostgreSQL rejects the overlap and
 * the next table is tried.
 */
async function placeOnTable(
  db: Database,
  { date, time, partySize }: Wish,
  now: Temporal.Instant,
  write: (tx: Database, placement: Placement) => Promise<Booking | undefined>,
  ignoredBookingId?: number,
) {
  const slot = findSlot({ date, time, partySize }, now)
  const freeTables = await loadFreeTables(db, partySize, slot, ignoredBookingId)

  for (const table of freeTables(slot)) {
    try {
      // Inside a change this is a savepoint, so a rejected attempt undoes only itself.
      return await db.transaction(async (tx) => {
        // Two overlapping writes can deadlock in the constraint check, each waiting
        // for the other. Queueing for the table first prevents that.
        await tx.select().from(tables).where(eq(tables.id, table.id)).for('no key update')
        const { startsAt, endsAt } = slot
        return found(await write(tx, { tableId: table.id, startsAt, endsAt, partySize }))
      })
    } catch (error) {
      if (!isOverlap(error)) throw error
    }
  }

  const suggestions = await suggestSlots(db, date, slot, partySize, now, ignoredBookingId)
  throw new ApiError('slot_unavailable', {
    suggestions: suggestions.map(({ time, startsAt }) => ({ time, startsAt })),
  })
}

function findSlot({ date, time, partySize }: Wish, now: Temporal.Instant): Slot {
  const problem = dateProblem(date, now)
  if (problem) throw new ApiError(problem)
  const slot = slotsOn(date, partySize).find((candidate) => candidate.time === time)
  if (!slot) throw new ApiError('invalid_time')
  if (!hasEnoughNotice(slot, now)) throw new ApiError('too_late')
  return slot
}

const isOverlap = (error: unknown) =>
  error instanceof DrizzleQueryError &&
  error.cause instanceof pg.DatabaseError &&
  error.cause.code === '23P01'

function found(booking: Booking | undefined) {
  if (!booking) throw new Error('The booking was not returned')
  return booking
}
