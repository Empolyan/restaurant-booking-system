import type { Booking } from '../db/schema.ts'
import { toLocal } from './slots.ts'

type Status = Booking['status']

/** These keep a table taken. The exclusion constraint names the same two. */
export const activeStatuses: Status[] = ['confirmed', 'seated']

export const isActive = (status: Status) => activeStatuses.includes(status)

/** Every status that staff can give a booking now. */
export function allowedStatuses(
  { status, endsAt }: Pick<Booking, 'status' | 'endsAt'>,
  now: Temporal.Instant,
): Status[] {
  if (status === 'confirmed') return ['seated', 'cancelled', 'no_show']
  // Back to confirmed corrects a click on the wrong booking.
  if (status === 'seated') return ['completed', 'confirmed']
  // The others are final, except to undo a mistake while the party can still be at the table.
  if (Temporal.Instant.compare(now, endsAt) < 0) return activeStatuses
  // Many guests leave after their time, so that click can be corrected for the rest of the day.
  const isSameDay = toLocal(now).toPlainDate().equals(toLocal(endsAt).toPlainDate())
  return status === 'completed' && isSameDay ? ['seated'] : []
}
