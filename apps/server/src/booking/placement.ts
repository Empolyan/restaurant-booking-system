import { DrizzleQueryError, eq } from 'drizzle-orm'
import pg from 'pg'
import { config } from '../config.ts'
import type { Database } from '../db/client.ts'
import { bookings, tables, type Booking } from '../db/schema.ts'
import { ApiError } from '../errors.ts'
import { loadFreeTables, suggestSlots } from './availability.ts'
import { dateProblem, slotsOn, startsInTime, type Limits, type Slot } from './slots.ts'

export interface Wish {
  date: string
  time: string
  partySize: number
}

type Placement = Pick<Booking, 'tableId' | 'startsAt' | 'endsAt' | 'partySize'>

export interface PlacementRules {
  limits: Limits
  /** The booking that is being moved. It does not stand in its own way. */
  moving?: Booking
  /** The only table that will do. */
  tableId?: number | undefined
  /** A table to try before the smaller ones. */
  preferredTableId?: number
}

/**
 * Writes a booking on the smallest free table, unless the rules name another.
 * The list of free tables may be out of date by the time of writing. Then
 * PostgreSQL rejects the overlap and the next table is tried.
 */
export async function placeOnTable(
  db: Database,
  wish: Wish,
  { limits, moving, tableId, preferredTableId }: PlacementRules,
  write: (tx: Database, placement: Placement) => Promise<Booking>,
) {
  const { date, partySize } = wish
  const slot = findSlot(wish, limits, moving)
  const freeTables = (await loadFreeTables(db, partySize, slot, limits.now, moving?.id))(slot)
  const candidates =
    tableId === undefined
      ? freeTables.toSorted(
          (a, b) => Number(b.id === preferredTableId) - Number(a.id === preferredTableId),
        )
      : freeTables.filter((table) => table.id === tableId)

  for (const table of candidates) {
    try {
      // Inside a change this is a savepoint, so a rejected attempt undoes only itself.
      return await db.transaction(async (tx) => {
        await lockTable(tx, table.id)
        const { startsAt, endsAt } = slot
        return await write(tx, { tableId: table.id, startsAt, endsAt, partySize })
      })
    } catch (error) {
      if (!isOverlap(error)) throw error
    }
  }

  if (tableId !== undefined) {
    const seats = config.tables.find((table) => table.id === tableId)?.seats ?? 0
    throw new ApiError(seats < partySize ? 'table_too_small' : 'table_taken')
  }
  const suggestions = await suggestSlots(db, date, slot, partySize, limits, moving?.id)
  throw new ApiError('slot_unavailable', {
    suggestions: suggestions.map(({ time, startsAt }) => ({ time, startsAt })),
  })
}

/** Writes an active booking on the table it already has. */
export async function keepOnTable(
  tx: Database,
  booking: Booking,
  values: Partial<Booking>,
): Promise<Booking> {
  await lockTable(tx, booking.tableId)
  try {
    return await updateBooking(tx, booking, values)
  } catch (error) {
    throw isOverlap(error) ? new ApiError('table_taken') : error
  }
}

export async function updateBooking(tx: Database, booking: Booking, values: Partial<Booking>) {
  const [updated] = await tx
    .update(bookings)
    // Whatever someone does to an invented booking, from then on it is theirs.
    .set({ ...values, arrivesAt: null, leavesAt: null })
    .where(eq(bookings.id, booking.id))
    .returning()
  return found(updated)
}

/**
 * Two overlapping writes can deadlock in the constraint check, each waiting for
 * the other. Queueing for the table first prevents that.
 */
export const lockTable = (tx: Database, id: number) =>
  tx.select().from(tables).where(eq(tables.id, id)).for('no key update')

function findSlot({ date, time, partySize }: Wish, limits: Limits, moving?: Booking): Slot {
  const slot = slotsOn(date, partySize).find((candidate) => candidate.time === time)
  // A party that has already sat down can still get another table or grow.
  if (slot && moving?.startsAt.equals(slot.startsAt)) return slot

  const problem = dateProblem(date, limits)
  if (problem) throw new ApiError(problem)
  if (!slot) throw new ApiError('invalid_time')
  if (!startsInTime(slot, limits)) throw new ApiError('too_late')
  return slot
}

const isOverlap = (error: unknown) =>
  error instanceof DrizzleQueryError &&
  error.cause instanceof pg.DatabaseError &&
  error.cause.code === '23P01'

export function found(booking: Booking | undefined) {
  if (!booking) throw new Error('The booking was not returned')
  return booking
}
