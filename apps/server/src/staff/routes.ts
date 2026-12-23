import { createRoute, type OpenAPIHono } from '@hono/zod-openapi'
import type { Context } from 'hono'
import { StaffMember, type StaffEnv } from '../auth/routes.ts'
import type { Database } from '../db/client.ts'
import { failure, json, unreadableBody } from '../responses.ts'
import { changeStaffBooking, changeStatus, createStaffBooking, loadDay } from './bookings.ts'
import {
  BookingId,
  Day,
  DayQuery,
  NewStaffBooking,
  StaffBooking,
  StaffBookingChange,
  StatusChange,
} from './schemas.ts'
import { staffView } from './view.ts'

const security = [{ staffSession: [] }]
const notSignedIn = failure('`not_signed_in`')
const unknownBooking = failure('`booking_not_found`')

const placementFailures = {
  ...unreadableBody,
  401: notSignedIn,
  422: failure('`validation_error`, `invalid_time`, `closed` or `too_late`'),
}

const meRoute = createRoute({
  method: 'get',
  path: '/me',
  summary: 'Get who is signed in',
  security,
  responses: { 200: json(StaffMember, 'The signed-in person'), 401: notSignedIn },
})

const dayRoute = createRoute({
  method: 'get',
  path: '/day',
  summary: 'Get everything about one day',
  security,
  request: { query: DayQuery },
  responses: {
    200: json(Day, 'The day'),
    401: notSignedIn,
    422: failure('`validation_error`'),
  },
})

const createBookingRoute = createRoute({
  method: 'post',
  path: '/bookings',
  summary: 'Enter a booking for someone',
  description:
    'Without the notice and the 60 days that apply to customers. The slot that is running now can ' +
    'still be used, for people at the door.',
  security,
  request: { body: { ...json(NewStaffBooking, 'The booking'), required: true } },
  responses: {
    201: json(StaffBooking, 'Booked'),
    ...placementFailures,
    403: failure('`invalid_origin`'),
    409: failure(
      '`slot_unavailable` with suggestions, or `table_taken` or `table_too_small` for a chosen table',
    ),
    429: failure('`too_many_bookings`: only in the demo, with the bookings made on the site'),
  },
})

const changeBookingRoute = createRoute({
  method: 'patch',
  path: '/bookings/{id}',
  summary: 'Change a confirmed or seated booking, completely or not at all',
  security,
  request: {
    params: BookingId,
    body: { ...json(StaffBookingChange, 'The changes'), required: true },
  },
  responses: {
    200: json(StaffBooking, 'The changed booking'),
    ...placementFailures,
    403: failure('`contact_hidden` or `invalid_origin`'),
    404: unknownBooking,
    409: failure(
      '`booking_not_active`, `slot_unavailable` with suggestions, or `table_taken` or ' +
        '`table_too_small` for a chosen table',
    ),
  },
})

const statusRoute = createRoute({
  method: 'post',
  path: '/bookings/{id}/status',
  summary: 'Change the status of a booking to one of its `allowedStatuses`',
  security,
  request: {
    params: BookingId,
    body: { ...json(StatusChange, 'The new status'), required: true },
  },
  responses: {
    200: json(StaffBooking, 'The changed booking'),
    ...unreadableBody,
    401: notSignedIn,
    403: failure('`invalid_origin`'),
    404: unknownBooking,
    409: failure('`status_not_allowed`, or `table_taken` when undoing'),
    422: failure('`validation_error`'),
  },
})

export function addStaffRoutes(
  app: OpenAPIHono<StaffEnv>,
  db: Database,
  now: () => Temporal.Instant,
  /** Whose new bookings are limited, or nobody. */
  limitedVisitor: (c: Context) => string | undefined,
) {
  app.openAPIRegistry.registerComponent('securitySchemes', 'staffSession', {
    type: 'apiKey',
    in: 'cookie',
    name: 'better-auth.session_token',
    description: 'Set by signing in. With https, the name starts with `__Secure-`.',
  })

  app.openapi(meRoute, (c) => c.json(c.var.staff, 200))

  app.openapi(dayRoute, async (c) => {
    const at = now()
    const day = await loadDay(db, c.req.valid('query').date, at)
    const view = day.bookings.map((booking) => staffView(booking, c.var.staff.role, at))
    return c.json({ ...day, bookings: view }, 200)
  })

  app.openapi(createBookingRoute, async (c) => {
    const at = now()
    const { role } = c.var.staff
    const visitor = role === 'staff' ? undefined : limitedVisitor(c)
    const booking = await createStaffBooking(db, c.req.valid('json'), at, visitor)
    return c.json(staffView(booking, role, at), 201)
  })

  app.openapi(changeBookingRoute, async (c) => {
    const at = now()
    const { id } = c.req.valid('param')
    const { role } = c.var.staff
    const booking = await changeStaffBooking(db, id, c.req.valid('json'), role, at)
    return c.json(staffView(booking, role, at), 200)
  })

  app.openapi(statusRoute, async (c) => {
    const at = now()
    const { id } = c.req.valid('param')
    const booking = await changeStatus(db, id, c.req.valid('json').status, at)
    return c.json(staffView(booking, c.var.staff.role, at), 200)
  })
}
