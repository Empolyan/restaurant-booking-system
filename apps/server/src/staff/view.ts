import type { z } from '@hono/zod-openapi'
import type { StaffEnv } from '../auth/routes.ts'
import { localParts } from '../booking/slots.ts'
import { allowedStatuses } from '../booking/statuses.ts'
import type { Booking } from '../db/schema.ts'
import type { StaffBooking } from './schemas.ts'

export type Role = StaffEnv['Variables']['staff']['role']

/** Anyone can open the demo, so it must not show the contacts of real visitors. */
export const isContactHidden = (booking: Booking, role: Role) =>
  role !== 'staff' && !booking.invented

/** Of the first and the last name only, and only letters, because everyone in the demo sees them. */
function initials(name: string) {
  const all = name.split(/\s+/).flatMap((word) => word.match(/\p{L}/u) ?? [])
  const shown = all.length > 1 ? [all[0], all.at(-1)] : all
  return shown.map((letter) => `${letter}.`).join(' ')
}

/** What the dashboard sees. Every booking that leaves the staff API goes through here. */
export function staffView(
  booking: Booking,
  role: Role,
  now: Temporal.Instant,
): z.infer<typeof StaffBooking> {
  const { id, code, status, tableId, startsAt, endsAt, partySize, locale, createdAt } = booking
  const { name, email, phone, notes } = booking
  const contactHidden = isContactHidden(booking, role)
  return {
    id,
    code,
    status,
    tableId,
    ...localParts(startsAt),
    startsAt: startsAt.toString(),
    endsAt: endsAt.toString(),
    partySize,
    ...(contactHidden
      ? {
          name: initials(name),
          email: email && '•••@•••',
          phone: phone && '••• ••• •••',
          notes: null,
        }
      : { name, email, phone, notes }),
    hasNotes: notes !== null,
    contactHidden,
    locale,
    createdAt: createdAt.toString(),
    allowedStatuses: allowedStatuses(booking, now),
  }
}
