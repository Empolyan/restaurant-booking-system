import type { Rules } from '../lib/restaurant'
import type { Booking, Day, Status, Table } from './api'

/** Guests get this long before the dashboard calls them late. */
const graceMinutes = 10

/** A status, with the two that ask for attention told apart. */
export type Situation = Status | 'late' | 'over'

export function situationOf({ status, start, end }: Booking, now: number): Situation {
  if (status === 'confirmed' && now >= start + graceMinutes) return 'late'
  if (status === 'seated' && now >= end) return 'over'
  return status
}

/** Whether the booking still needs its table. */
export const isActive = ({ status }: Booking) => status === 'confirmed' || status === 'seated'

/** Whether its guests will not be there, so that it no longer counts. */
export const isGone = ({ status }: Booking) => status === 'cancelled' || status === 'no_show'

export const shortestStay = (rules: Rules) =>
  Math.min(...rules.durations.map(({ minutes }) => minutes))

/**
 * How a table stands. `free` has room for the shortest stay, `held` does not
 * because of the booking that comes next, and `taken` is about another moment
 * than the present, when nobody can know who really came.
 */
export type TableState =
  | { kind: 'free'; next?: Booking }
  | { kind: 'held' | 'late' | 'taken'; booking: Booking }
  /** `others` sat down before the first party left. */
  | { kind: 'seated' | 'over'; booking: Booking; others: Booking[] }

/** How a table stands at a moment of the day, or right now when `at` is left out. */
export function tableState(
  table: Table,
  { bookings }: Day,
  shortest: number,
  now: number,
  at?: number,
): TableState {
  const own = bookings.filter(({ tableId }) => tableId === table.id)
  const moment = at ?? now

  if (at === undefined) {
    const [booking, ...others] = own.filter(({ status }) => status === 'seated')
    if (booking) return { kind: situationOf(booking, now) === 'over' ? 'over' : 'seated', booking, others }
  } else {
    const taken = own.find(
      (booking) =>
        (isActive(booking) || booking.status === 'completed') &&
        booking.start <= at &&
        at < booking.end,
    )
    if (taken) return { kind: 'taken', booking: taken }
  }

  const next = own.find(
    ({ status, start, end }) =>
      status === 'confirmed' && (at === undefined ? end > now : start > at),
  )
  if (!next || next.start - moment >= shortest) return { kind: 'free', next }
  return { kind: situationOf(next, now) === 'late' ? 'late' : 'held', booking: next }
}

export interface Start {
  time: number
  /** The tables that are free for the whole stay, smallest first. */
  tables: Table[]
}

/**
 * Every time a party can start on a day, also when all tables are taken. The
 * slot that is running now counts, for people at the door. The API decides in
 * the end, because someone else may be faster.
 */
export function startTimes(
  { services, tables, bookings }: Day,
  rules: Rules,
  partySize: number,
  now: number,
  moving?: Booking,
): Start[] {
  const stay = rules.durations.find(({ maxPartySize }) => partySize <= maxPartySize)?.minutes
  if (stay === undefined) return []
  const others = bookings
    .filter((booking) => isActive(booking) && booking.id !== moving?.id)
    // Guests who stay longer than planned still have their table.
    .map(({ tableId, status, start, end }) => ({
      tableId,
      start,
      end: status === 'seated' && Number.isFinite(now) ? Math.max(end, now + 1) : end,
    }))
  const suitable = tables
    .filter(({ seats }) => seats >= partySize)
    .toSorted((a, b) => a.seats - b.seats || a.id - b.id)

  return services.flatMap(({ opens, closes }) => {
    const starts: Start[] = []
    for (let time = opens; time + stay <= closes; time += rules.slotMinutes) {
      if (time <= now - rules.slotMinutes && time !== moving?.start) continue
      const free = suitable.filter(
        ({ id }) =>
          !others.some(
            (other) => other.tableId === id && other.start < time + stay && time < other.end,
          ),
      )
      starts.push({ time, tables: free })
    }
    return starts
  })
}
