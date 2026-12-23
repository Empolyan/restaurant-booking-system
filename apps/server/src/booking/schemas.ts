import { z } from '@hono/zod-openapi'
import { config } from '../config.ts'
import { bookingStatus, locale } from '../db/schema.ts'
import { errorCodes } from '../errors.ts'

const { min, max } = config.partySize
const { maxLength } = config

const date = z.iso.date().openapi({ example: '2027-03-10' })
const time = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
  .openapi({ example: '19:30', description: 'Local time in the restaurant' })
const partySize = z.int().min(min).max(max).openapi({ example: 2 })
const instant = z.iso.datetime().openapi({ example: '2027-03-10T19:30:00Z' })

// PostgreSQL cannot store the NUL character, and the others have no place here either.
const noControls = (text: string) => !/\p{Cc}/u.test(text)
const onlyLineBreaks = (text: string) => noControls(text.replace(/[\r\n\t]/g, ''))

// Without this, a name of invisible characters would look blank to staff.
const hasLetter = (text: string) => /\p{L}/u.test(text)

const contact = {
  name: z.string().trim().min(1, { abort: true }).max(maxLength.name).refine(noControls).refine(hasLetter),
  email: z.email().max(maxLength.email),
  phone: z
    .string()
    .trim()
    .regex(/^[+(]?\d[\d ().-]{5,28}$/)
    .openapi({ example: '+351 900 000 000' }),
  notes: z.string().trim().max(maxLength.notes).refine(onlyLineBreaks).nullable().optional(),
}

export const AvailabilityQuery = z.object({
  date,
  partySize: z.coerce
    .number()
    .int()
    .min(min)
    .max(max)
    // Without an explicit type, coerced values are documented as nullable.
    .openapi({ type: 'integer', minimum: min, maximum: max, example: 2 }),
})

export const NewBooking = z
  .strictObject({
    date,
    time,
    partySize,
    ...contact,
    locale: z.enum(locale.enumValues),
    manageToken: z
      .string()
      .regex(/^[\w-]{43}$/)
      .openapi({
        description:
          'Secret for the private link: 32 random bytes in base64url, made by the client. ' +
          'Sending it again returns the booking it already made, so a retry never books twice.',
      }),
  })
  .openapi('NewBooking')

export const BookingChange = z
  .strictObject({ date, time, partySize, ...contact })
  .partial()
  .refine((change) => Object.keys(change).length > 0)
  .openapi('BookingChange', { description: 'At least one field. Missing fields stay as they are.' })

const Slot = z.object({ time, startsAt: instant }).openapi('Slot')

export const Availability = z
  .object({
    date,
    partySize,
    slots: z.array(Slot),
    reason: z
      .enum(['closed', 'too_late', 'too_far_ahead', 'fully_booked'])
      .optional()
      .openapi({ description: 'Why there are no slots. Only present when `slots` is empty.' }),
  })
  .openapi('Availability')

export const Booking = z
  .object({
    code: z.string().openapi({
      example: 'K7PM4XRT',
      description: 'For people to refer to the booking. It gives no access.',
    }),
    status: z.enum(bookingStatus.enumValues),
    date,
    time,
    startsAt: instant,
    endsAt: instant,
    partySize,
    name: z.string(),
    email: z.string(),
    phone: z.string(),
    notes: z.string().nullable(),
    locale: z.enum(locale.enumValues),
    canChange: z.boolean().openapi({ description: 'Whether it can be changed or cancelled now' }),
    changeDeadline: instant.openapi({ description: 'Last moment to change or cancel' }),
  })
  .openapi('Booking')

export const Config = z
  .object({
    timezone: z.string().openapi({ example: config.timezone }),
    partySize: z.object({ min: z.int(), max: z.int() }),
    closedWeekdays: z
      .array(z.int().min(1).max(7))
      .openapi({ description: 'ISO weekdays: 1 is Monday, 7 is Sunday' }),
    services: z.array(z.object({ name: z.enum(['lunch', 'dinner']), opens: time, closes: time })),
    slotMinutes: z.int(),
    durations: z
      .array(z.object({ maxPartySize: z.int(), minutes: z.int() }))
      .openapi({ description: 'The first entry that covers the party applies' }),
    bookingWindow: z.object({
      minNoticeHours: z.int(),
      maxDaysAhead: z.int(),
      firstDate: date.openapi({ description: 'Today in the restaurant' }),
      lastDate: date.openapi({ description: 'Last bookable date' }),
    }),
    changeNoticeHours: z.int(),
    maxLength: z.object({ name: z.int(), email: z.int(), notes: z.int() }),
  })
  .openapi('Config')

export const ApiErrorBody = z
  .object({
    error: z.enum(errorCodes).openapi({ description: 'Stable code. Translate by this.' }),
    message: z.string().optional().openapi({ description: 'English text for developers' }),
    issues: z
      .array(z.object({ path: z.string(), code: z.string() }))
      .optional()
      .openapi({ description: 'The invalid fields, with `validation_error`' }),
    suggestions: z
      .array(Slot)
      .optional()
      .openapi({ description: 'Nearest free times that day, with `slot_unavailable`' }),
  })
  .openapi('Error')
