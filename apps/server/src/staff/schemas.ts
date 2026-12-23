import { z } from '@hono/zod-openapi'
import * as booking from '../booking/schemas.ts'
import { config } from '../config.ts'
import { bookingStatus, locale } from '../db/schema.ts'

const { time, partySize, instant } = booking
const status = z.enum(bookingStatus.enumValues)

// Staff can book far ahead, so this catches slips of the finger in the year.
const date = booking.date.refine((value) => value >= '2000' && value < '2100')

const tableId = z
  .int()
  .refine((id) => config.tables.some((table) => table.id === id))
  .openapi({ example: 7 })

const contact = {
  ...booking.contact,
  email: booking.contact.email.nullable().optional(),
  phone: booking.contact.phone.nullable().optional(),
}

export const BookingId = z.object({
  id: z.coerce
    .number()
    .int()
    .min(1)
    .max(2_147_483_647)
    // Without an explicit type, coerced values are documented as nullable.
    .openapi({ param: { name: 'id', in: 'path' }, type: 'integer', minimum: 1, example: 1 }),
})

export const DayQuery = z.object({ date })

export const NewStaffBooking = z
  .strictObject({
    date,
    time,
    partySize,
    ...contact,
    tableId: tableId
      .optional()
      .openapi({ description: 'Without it, the smallest free table is chosen' }),
  })
  .openapi('NewStaffBooking')

export const StaffBookingChange = z
  .strictObject({
    date,
    time,
    partySize,
    ...contact,
    tableId: tableId.openapi({
      description:
        'Without it, the booking stays on its table if possible, or else gets the smallest free one',
    }),
  })
  .partial()
  .refine((change) => Object.keys(change).length > 0)
  .openapi('StaffBookingChange', {
    description: 'At least one field. Missing fields stay as they are, and null clears a field.',
  })

export const StatusChange = z.strictObject({ status }).openapi('StatusChange')

export const StaffBooking = z
  .object({
    id: z.int(),
    code: z.string().openapi({ example: 'K7PM4XRT' }),
    status,
    tableId: z.int(),
    date: booking.date,
    time,
    startsAt: instant,
    endsAt: instant,
    partySize,
    name: z.string(),
    email: z.string().nullable(),
    phone: z.string().nullable(),
    notes: z.string().nullable(),
    hasNotes: z
      .boolean()
      .openapi({ description: 'Also true when there are notes that the demo account cannot see' }),
    contactHidden: z.boolean().openapi({
      description:
        'The name is reduced to initials, email and phone are masked and the notes are left out. ' +
        'The demo account gets this for bookings of real visitors and cannot change their contact.',
    }),
    locale: z.enum(locale.enumValues),
    createdAt: instant,
    allowedStatuses: z
      .array(status)
      .openapi({ description: 'What the status can change to now' }),
  })
  .openapi('StaffBooking')

export const Day = z
  .object({
    date: booking.date,
    closed: z.boolean(),
    services: z
      .array(z.object({ name: z.enum(['lunch', 'dinner']), opens: time, closes: time }))
      .openapi({ description: 'The opening hours of this day. Empty when closed.' }),
    tables: z.array(z.object({ id: z.int(), seats: z.int() })),
    bookings: z
      .array(StaffBooking)
      .openapi({ description: 'All bookings that start on this day, in order of time and table' }),
    totals: z
      .object({
        bookings: z.int(),
        guests: z.int(),
        tables: z.int().openapi({ description: 'Tables with at least one booking' }),
        occupiedNow: z.int().nullable().openapi({
          description: 'Tables where someone is seated right now. Null unless the date is today.',
        }),
      })
      .openapi({ description: 'Without cancelled bookings and no-shows' }),
  })
  .openapi('Day')
