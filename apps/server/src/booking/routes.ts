import { createRoute, type OpenAPIHono, type z } from '@hono/zod-openapi'
import type { Context } from 'hono'
import { config } from '../config.ts'
import type { Database } from '../db/client.ts'
import type { Booking as BookingRow } from '../db/schema.ts'
import { ApiError } from '../errors.ts'
import { failure, json, unreadableBody } from '../responses.ts'
import { findAvailability } from './availability.ts'
import {
  canChange,
  cancelBooking,
  changeBooking,
  changeDeadline,
  createBooking,
  getBooking,
} from './bookings.ts'
import {
  Availability,
  AvailabilityQuery,
  Booking,
  BookingChange,
  Config,
  NewBooking,
} from './schemas.ts'
import { bookingWindow, customerLimits, localParts } from './slots.ts'

const bodyFailures = {
  ...unreadableBody,
  422: failure('`validation_error`, `invalid_time`, `closed`, `too_late` or `too_far_ahead`'),
}
const security = [{ manageToken: [] }]
const unknownToken = failure('`booking_not_found`: missing or unknown token')

const configRoute = createRoute({
  method: 'get',
  path: '/config',
  summary: 'Get the opening hours and booking rules',
  responses: { 200: json(Config, 'The rules') },
})

const availabilityRoute = createRoute({
  method: 'get',
  path: '/availability',
  summary: 'List the free start times of a day',
  description:
    'With a manage token, the times that booking could move to: it does not stand in its own way.',
  security: [{}, ...security],
  request: { query: AvailabilityQuery },
  responses: {
    200: json(Availability, 'Free times'),
    404: failure('`booking_not_found`: unknown token'),
    422: failure('`validation_error`'),
  },
})

const createBookingRoute = createRoute({
  method: 'post',
  path: '/bookings',
  summary: 'Book a table',
  request: { body: { ...json(NewBooking, 'The booking'), required: true } },
  responses: {
    200: json(Booking, 'This token had already made a booking, which stays as it is'),
    201: json(Booking, 'Booked'),
    409: failure('`slot_unavailable`, with suggestions'),
    ...bodyFailures,
    429: failure('`too_many_bookings`: the limit of new bookings from one address per day'),
  },
})

const getBookingRoute = createRoute({
  method: 'get',
  path: '/bookings/manage',
  summary: 'Get a booking by its private token',
  security,
  responses: { 200: json(Booking, 'The booking'), 404: unknownToken },
})

const changeBookingRoute = createRoute({
  method: 'patch',
  path: '/bookings/manage',
  summary: 'Change a booking, completely or not at all',
  security,
  request: { body: { ...json(BookingChange, 'The changes'), required: true } },
  responses: {
    200: json(Booking, 'The changed booking'),
    404: unknownToken,
    409: failure(
      '`slot_unavailable` with suggestions, `booking_not_active` or `change_deadline_passed`',
    ),
    ...bodyFailures,
  },
})

const cancelBookingRoute = createRoute({
  method: 'post',
  path: '/bookings/manage/cancel',
  summary: 'Cancel a booking',
  security,
  responses: {
    200: json(Booking, 'The cancelled booking'),
    404: unknownToken,
    409: failure('`booking_not_active` or `change_deadline_passed`'),
  },
})

export function addBookingRoutes(
  app: OpenAPIHono,
  db: Database,
  now: () => Temporal.Instant,
  /** Whose new bookings are limited, or nobody. */
  limitedVisitor: (c: Context) => string | undefined,
) {
  app.openAPIRegistry.registerComponent('securitySchemes', 'manageToken', {
    type: 'http',
    scheme: 'bearer',
    description: 'The `manageToken` that made the booking',
  })

  app.openapi(configRoute, (c) => {
    const { firstDate, lastDate } = bookingWindow(now())
    const { timezone, partySize, closedWeekdays, services, slotMinutes, durations } = config
    const { minNoticeHours, maxDaysAhead, changeNoticeHours, maxLength } = config
    return c.json(
      {
        timezone,
        partySize,
        closedWeekdays,
        services,
        slotMinutes,
        durations,
        bookingWindow: {
          minNoticeHours,
          maxDaysAhead,
          firstDate: firstDate.toString(),
          lastDate: lastDate.toString(),
        },
        changeNoticeHours,
        maxLength,
      },
      200,
    )
  })

  app.openapi(availabilityRoute, async (c) => {
    const { date, partySize } = c.req.valid('query')
    const own = c.req.header('Authorization') ? await getBooking(db, bearerToken(c)) : undefined
    const { slots, reason } = await findAvailability(
      db,
      date,
      partySize,
      customerLimits(now()),
      own?.id,
    )
    return c.json(
      {
        date,
        partySize,
        slots: slots.map(({ time, startsAt }) => ({ time, startsAt: startsAt.toString() })),
        reason,
      },
      200,
    )
  })

  app.openapi(createBookingRoute, async (c) => {
    const input = c.req.valid('json')
    const { booking, isNew } = await createBooking(db, input, now(), limitedVisitor(c))
    return c.json(view(booking, now()), isNew ? 201 : 200)
  })

  app.openapi(getBookingRoute, async (c) =>
    c.json(view(await getBooking(db, bearerToken(c)), now()), 200),
  )

  app.openapi(changeBookingRoute, async (c) => {
    const booking = await changeBooking(db, bearerToken(c), c.req.valid('json'), now())
    return c.json(view(booking, now()), 200)
  })

  app.openapi(cancelBookingRoute, async (c) =>
    c.json(view(await cancelBooking(db, bearerToken(c), now()), now()), 200),
  )
}

function bearerToken(c: Context) {
  const token = c.req.header('Authorization')?.match(/^Bearer +(\S+)$/i)?.[1]
  if (!token) throw new ApiError('booking_not_found')
  return token
}

/** What the customer sees: no table, token hash or internal id. */
function view(booking: BookingRow, now: Temporal.Instant): z.infer<typeof Booking> {
  const { code, status, startsAt, endsAt, partySize, name, email, phone, notes, locale } = booking
  return {
    code,
    status,
    ...localParts(startsAt),
    startsAt: startsAt.toString(),
    endsAt: endsAt.toString(),
    partySize,
    name,
    // Only staff can leave these out, and their bookings have no private link.
    email: email ?? '',
    phone: phone ?? '',
    notes,
    locale,
    canChange: canChange(booking, now),
    changeDeadline: changeDeadline(booking).toString(),
  }
}
