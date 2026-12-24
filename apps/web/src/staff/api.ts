import { queryOptions } from '@tanstack/react-query'
import createClient from 'openapi-fetch'
import type { components, paths } from '../api/schema'
import { isResting } from './rest'
import { minutesOf } from './time'

type Schemas = components['schemas']
type ErrorBody = Schemas['Error']

/** A request that did not work out, with the code to translate. */
export class Failure extends Error {
  readonly code
  readonly suggestions

  constructor(
    code: ErrorBody['error'] | 'unreachable' | 'no_answer',
    suggestions: Schemas['Slot'][] = [],
  ) {
    super(code)
    this.code = code
    this.suggestions = suggestions
  }
}

/** Longer than a slow answer takes, and short enough to try again while a guest waits. */
const patienceMs = 10_000

/** Gives up in the end. Otherwise a change could still arrive when nobody expects it any more. */
async function ask(request: Request) {
  try {
    return await fetch(request, { signal: AbortSignal.timeout(patienceMs) })
  } catch (error) {
    const isLate = error instanceof DOMException && error.name === 'TimeoutError'
    // A change may have arrived all the same, and that has to be said.
    throw new Failure(isLate && request.method !== 'GET' ? 'no_answer' : 'unreachable')
  }
}

export const api = createClient<paths>({ baseUrl: '/', fetch: ask })

/**
 * For everything that is sent. Without a connection it fails at once, instead of
 * waiting for one and then changing a day that has moved on.
 */
export const sendNow = { networkMode: 'always' } as const

interface Answer<T> {
  data?: T
  error?: unknown
  response: Response
}

/** The data of an answer, or a `Failure`. */
export async function read<T>(request: Promise<Answer<T>>): Promise<T> {
  const { data, error, response } = await request.catch((error: unknown) => {
    throw error instanceof Failure ? error : new Failure('unreachable')
  })
  if (response.ok) return data as T
  // Whatever stands between the site and the API answers without a code.
  const body = error as Partial<ErrorBody> | undefined
  throw new Failure(body?.error ?? 'unreachable', body?.suggestions)
}

export const sessionQuery = queryOptions({
  queryKey: ['staff', 'session'],
  queryFn: () => read(api.GET('/api/auth/get-session')),
  networkMode: 'always',
  staleTime: 60_000,
  retry: false,
})

type StaffBooking = Schemas['StaffBooking']
export type Status = StaffBooking['status']

export interface Booking extends StaffBooking {
  /** Its place in the day, in minutes since midnight. */
  start: number
  end: number
  /** Made only a moment ago. */
  isNew: boolean
}
export type Table = Schemas['Day']['tables'][number]
export interface Service {
  name: Schemas['Day']['services'][number]['name']
  opens: number
  closes: number
}
export type Day = Omit<Schemas['Day'], 'bookings' | 'services'> & {
  services: Service[]
  bookings: Booking[]
}

function placeInDay(booking: StaffBooking): Booking {
  const start = minutesOf(booking.time)
  const length = (Date.parse(booking.endsAt) - Date.parse(booking.startsAt)) / 60_000
  const isNew = Date.now() - Date.parse(booking.createdAt) < 10 * 60_000
  return { ...booking, start, end: start + length, isNew }
}

export const dayKey = (date: string) => ['staff', 'day', date]

export const dayQuery = (date: string) =>
  queryOptions({
    queryKey: dayKey(date),
    queryFn: async ({ client }): Promise<Day> => {
      const day = await read(api.GET('/api/staff/day', { params: { query: { date } } })).catch(
        (error: unknown) => {
          // The dashboard then asks to sign in again.
          if (error instanceof Failure && error.code === 'not_signed_in') {
            client.setQueryData(sessionQuery.queryKey, null)
          }
          throw error
        },
      )
      return {
        ...day,
        services: day.services.map(({ name, opens, closes }) => ({
          name,
          opens: minutesOf(opens),
          closes: minutesOf(closes),
        })),
        bookings: day.bookings.map(placeInDay),
      }
    },
    // While the tab is hidden nothing is asked. On return it is, whatever the age of the data.
    refetchInterval: () => !isResting() && 7000,
    refetchOnWindowFocus: 'always',
    // Trying without a connection as well shows when the data got old.
    networkMode: 'always',
    retry: false,
  })
