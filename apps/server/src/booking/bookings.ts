import { createHash, randomInt } from 'node:crypto'
import { eq, type SQL } from 'drizzle-orm'
import { config } from '../config.ts'
import type { Database } from '../db/client.ts'
import { bookings, type Booking } from '../db/schema.ts'
import { ApiError } from '../errors.ts'
import { limitBookings } from '../visitors.ts'
import {
  found,
  keepOnTable,
  placeOnTable,
  updateBooking,
  type PlacementRules,
  type Wish,
} from './placement.ts'
import { customerLimits, localParts, type Limits } from './slots.ts'

interface Contact {
  name: string
  email?: string | null | undefined
  phone?: string | null | undefined
  notes?: string | null | undefined
}

type Details = Wish & Contact & Pick<PlacementRules, 'tableId'>
/** Only bookings made on the site have a token, for their private link. */
export type NewBooking = Details & Pick<Booking, 'locale'> & { manageToken?: string }
export type BookingChange = { [K in keyof Details]?: Details[K] | undefined }

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex')

/** Without letters and digits that look alike. Long enough that collisions do not matter. */
export function randomCode(numberBelow: (max: number) => number = randomInt) {
  const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
  return Array.from({ length: 8 }, () => alphabet[numberBelow(alphabet.length)]).join('')
}

/**
 * Books once per token, because a visitor who got no answer tries again. Then
 * the first booking counts, whatever the second request asks for.
 */
export async function createBooking(
  db: Database,
  input: NewBooking & { manageToken: string },
  now: Temporal.Instant,
  visitor: string | undefined,
) {
  const earlier = await findBooking(db, input.manageToken)
  if (earlier) return { booking: earlier, isNew: false }
  try {
    return { booking: await insertBooking(db, input, customerLimits(now), visitor), isNew: true }
  } catch (error) {
    // The same request may have arrived twice at the same time.
    const twin = await findBooking(db, input.manageToken)
    if (twin) return { booking: twin, isNew: false }
    throw error
  }
}

export function insertBooking(
  db: Database,
  { name, email, phone, notes, locale, tableId, manageToken, ...wish }: NewBooking,
  limits: Limits,
  /** Whose bookings are limited. */
  visitor: string | undefined,
) {
  const contact = { name, email, phone, notes: notes || null, locale }
  const tokenHash = manageToken && hashToken(manageToken)
  return limitBookings(db, visitor, limits.now, (tx) =>
    placeOnTable(tx, wish, { limits, tableId }, async (attempt, placement) => {
      const [created] = await attempt
        .insert(bookings)
        .values({ ...placement, ...contact, code: randomCode(), tokenHash })
        .returning()
      return found(created)
    }),
  )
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
    return applyChange(tx, booking, change, { limits: customerLimits(now) })
  })
}

/** Applies a change to a locked booking, completely or not at all. */
export function applyChange(
  tx: Database,
  booking: Booking,
  change: BookingChange,
  rules: PlacementRules,
) {
  const current = localParts(booking.startsAt)
  const { date = current.date, time = current.time, partySize = booking.partySize } = change
  const values = {
    ...mergeContact(booking, change),
    invented: booking.invented && !changesContact(booking, change),
  }

  const staysPut =
    date === current.date &&
    time === current.time &&
    partySize === booking.partySize &&
    (change.tableId ?? booking.tableId) === booking.tableId
  if (staysPut) return keepOnTable(tx, booking, values)

  return placeOnTable(
    tx,
    { date, time, partySize },
    { ...rules, tableId: change.tableId, moving: booking },
    (attempt, placement) => updateBooking(attempt, booking, { ...values, ...placement }),
  )
}

function mergeContact(booking: Booking, change: BookingChange) {
  const { name = booking.name, email = booking.email, phone = booking.phone } = change
  const notes = change.notes === undefined ? booking.notes : change.notes || null
  return { name, email, phone, notes }
}

function changesContact(booking: Booking, change: BookingChange) {
  const { name, email, phone, notes } = mergeContact(booking, change)
  return (
    name !== booking.name ||
    email !== booking.email ||
    phone !== booking.phone ||
    notes !== booking.notes
  )
}

export function cancelBooking(db: Database, token: string, now: Temporal.Instant) {
  return db.transaction(async (tx) => {
    const booking = await lockChangeableBooking(tx, token, now)
    return updateBooking(tx, booking, { status: 'cancelled' })
  })
}

export const changeDeadline = (booking: Booking) =>
  booking.startsAt.subtract({ hours: config.changeNoticeHours })

export const canChange = (booking: Booking, now: Temporal.Instant) =>
  booking.status === 'confirmed' && Temporal.Instant.compare(now, changeDeadline(booking)) <= 0

async function lockChangeableBooking(tx: Database, token: string, now: Temporal.Instant) {
  const booking = await lockBooking(tx, eq(bookings.tokenHash, hashToken(token)))
  if (booking.status !== 'confirmed') throw new ApiError('booking_not_active')
  if (!canChange(booking, now)) throw new ApiError('change_deadline_passed')
  return booking
}

/** Locks the row, so that two changes of one booking happen one after the other. */
export async function lockBooking(tx: Database, where: SQL) {
  const [booking] = await tx.select().from(bookings).where(where).for('update')
  if (!booking) throw new ApiError('booking_not_found')
  return booking
}
