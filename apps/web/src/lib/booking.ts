import { parseDate } from '@internationalized/date'
import { queryOptions } from '@tanstack/react-query'
import { api } from '../api/client'
import type { components } from '../api/schema'
import { weekdayOf } from './dates'
import { isTimeout } from './patience'
import type { Rules } from './restaurant'

type Schemas = components['schemas']
export type Booking = Schemas['Booking']
export type NewBooking = Schemas['NewBooking']
export type BookingChange = Schemas['BookingChange']
export type Slot = Schemas['Slot']
export type Availability = Schemas['Availability']

/** The codes of the API, and `unreachable` when no answer came at all. */
export type ProblemCode = Schemas['Error']['error'] | 'unreachable'

export class Problem extends Error {
  readonly code
  readonly suggestions
  /** The names of the fields that the server refused. */
  readonly fields

  constructor(code: ProblemCode, body?: Partial<Schemas['Error']>, cause?: unknown) {
    super(code, { cause })
    this.code = code
    this.suggestions = body?.suggestions ?? []
    this.fields = body?.issues?.map(({ path }) => path) ?? []
  }
}

async function answer<T>(request: Promise<{ data?: T; error?: unknown }>) {
  const { data, error } = await request.catch((cause: unknown) => {
    throw new Problem('unreachable', undefined, cause)
  })
  if (data) return data
  const body = error as Partial<Schemas['Error']> | undefined
  throw new Problem(body?.error ?? 'internal_error', body)
}

/** The connection or the server failed, so nobody knows whether the request went through. */
export const isAnswerLost = (problem: Error) =>
  problem instanceof Problem && ['unreachable', 'internal_error'].includes(problem.code)

/** Asking again helps when the answer was lost, not when it was no. */
const retry = (failures: number, problem: Error) =>
  failures < 2 && isAnswerLost(problem) && !isTimeout(problem.cause)

const withToken = (token: string | undefined) =>
  token ? { headers: { Authorization: `Bearer ${token}` } } : {}

/** With the token of a booking, that booking does not stand in its own way. */
const getAvailability = (date: string, partySize: number, token?: string) =>
  answer(
    api.GET('/api/availability', { params: { query: { date, partySize } }, ...withToken(token) }),
  )

export const availabilityQuery = (date: string, partySize: number, token?: string) =>
  queryOptions({
    queryKey: ['availability', date, partySize, token],
    queryFn: () => getAvailability(date, partySize, token),
    staleTime: 15_000,
    retry,
  })

/** Up to three days near a full one that still have a table. */
export const nearbyDaysQuery = (date: string, partySize: number, rules: Rules, token?: string) =>
  queryOptions({
    queryKey: ['availability', 'near', date, partySize, token],
    queryFn: async () => {
      const { firstDate, lastDate } = rules.bookingWindow
      const near = [1, -1, 2, -2, 3, -3, 4, -4]
        .map((days) => parseDate(date).add({ days }).toString())
        .filter((day) => day >= firstDate && day <= lastDate)
        .filter((day) => !rules.closedWeekdays.includes(weekdayOf(day)))
      const days = await Promise.all(near.map((day) => getAvailability(day, partySize, token)))
      return days
        .filter(({ slots }) => slots.length > 0)
        .slice(0, 3)
        .map((day) => day.date)
        .sort()
    },
    staleTime: 15_000,
    retry,
  })

export const getBooking = (token: string) =>
  answer(api.GET('/api/bookings/manage', withToken(token)))

export const bookingQuery = (token: string) =>
  queryOptions({
    queryKey: ['booking', token],
    queryFn: () => getBooking(token),
    retry,
  })

export const createBooking = (body: NewBooking) => answer(api.POST('/api/bookings', { body }))

export const changeBooking = (token: string, body: BookingChange) =>
  answer(api.PATCH('/api/bookings/manage', { body, ...withToken(token) }))

export const cancelBooking = (token: string) =>
  answer(api.POST('/api/bookings/manage/cancel', withToken(token)))

/** How long a party keeps its table, in minutes. */
export const durationFor = (partySize: number, rules: Rules) =>
  rules.durations.find(({ maxPartySize }) => partySize <= maxPartySize)?.minutes ?? 0

export const serviceAt = (time: string, rules: Rules) =>
  rules.services.find(({ opens, closes }) => time >= opens && time < closes)?.name
