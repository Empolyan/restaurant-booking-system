/** Every error code of the API, with its HTTP status. Clients translate by code. */
const errors = {
  invalid_request: [400, 'The request could not be read.'],
  not_signed_in: [401, 'Sign in first.'],
  wrong_credentials: [401, 'The email or the password is wrong.'],
  invalid_origin: [403, 'The request must come from the site itself.'],
  contact_hidden: [403, 'The demo account cannot change contact details that it cannot see.'],
  not_found: [404, 'There is nothing at this address.'],
  booking_not_found: [404, 'There is no such booking.'],
  slot_unavailable: [409, 'No table is free at this time.'],
  table_taken: [409, 'This table is taken at this time.'],
  table_too_small: [409, 'This table is too small for the party.'],
  booking_not_active: [409, 'The booking is no longer open to changes.'],
  status_not_allowed: [409, 'The booking cannot get this status now.'],
  change_deadline_passed: [409, 'It is too late to change or cancel this booking.'],
  body_too_large: [413, 'The request is too large.'],
  unsupported_media_type: [415, 'Send the request as application/json.'],
  validation_error: [422, 'Some fields are missing or invalid.'],
  invalid_time: [422, 'Bookings for this party cannot start at this time.'],
  closed: [422, 'The restaurant is closed on this day.'],
  too_late: [422, 'This time has passed or is too soon to book.'],
  too_far_ahead: [422, 'This date is too far ahead to book.'],
  too_many_requests: [429, 'Too many attempts. Try again in a minute.'],
  too_many_bookings: [429, 'This is a demonstration, with a limit of bookings per day.'],
  internal_error: [500, 'Something went wrong.'],
  demo_unavailable: [503, 'The demo account has not been created.'],
} as const

export type ErrorCode = keyof typeof errors
export const errorCodes = Object.keys(errors) as [ErrorCode, ...ErrorCode[]]

export class ApiError extends Error {
  readonly status
  readonly body

  constructor(code: ErrorCode, details: object = {}) {
    const [status, message] = errors[code]
    super(message)
    this.status = status
    this.body = { error: code, message, ...details }
  }
}
