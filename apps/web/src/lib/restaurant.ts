import { queryOptions, skipToken } from '@tanstack/react-query'
import { api } from '../api/client'
import { isTimeout } from './patience'

export const repositoryUrl = 'https://github.com/Empolyan/restaurant-booking-system'

/** Fictional on purpose: `.example` can never be a real address. */
export const contact = {
  phone: '+351 000 000 000',
  email: 'mesa@vagar.example',
  street: 'Rua do Faz de Conta, 0',
}

const retry = (failures: number, error: Error) => failures < 3 && !isTimeout(error)

/** Opening hours and booking rules, from the server so that they exist only once. */
export const rulesQuery = queryOptions({
  queryKey: ['rules'],
  queryFn: async () => {
    const { data } = await api.GET('/api/config')
    if (!data) throw new Error('Rules unavailable')
    return data
  },
  staleTime: 60_000,
  retry,
})
export type Rules = Awaited<ReturnType<NonNullable<typeof rulesQuery.queryFn>>>

const daysToLook = 7

/** The first free time for a party in the coming days, or null when all is full. */
export const nextTableQuery = (partySize: number, rules: Rules | undefined) =>
  queryOptions({
    queryKey: ['next-table', partySize, rules?.bookingWindow.firstDate],
    queryFn: rules
      ? async () => {
          const day = new Date(`${rules.bookingWindow.firstDate}T12:00:00Z`)
          for (let looked = 0; looked < daysToLook; looked++) {
            const date = day.toISOString().slice(0, 10)
            const query = { date, partySize }
            const { data } = await api.GET('/api/availability', { params: { query } })
            if (!data) throw new Error('Availability unavailable')
            const [slot] = data.slots
            if (slot) return { date, time: slot.time }
            day.setUTCDate(day.getUTCDate() + 1)
          }
          return null
        }
      : skipToken,
    staleTime: 60_000,
    retry,
  })

/** "today" or "tomorrow" by the visitor's own calendar, otherwise the weekday. */
export function dayName(date: string, locale: string, now = new Date()) {
  const day = new Date(`${date}T00:00:00Z`)
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())
  const daysAhead = (day.getTime() - today) / 86_400_000
  return daysAhead === 0 || daysAhead === 1
    ? new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }).format(daysAhead, 'day')
    : new Intl.DateTimeFormat(locale, { weekday: 'long', timeZone: 'UTC' }).format(day)
}

/** The weekdays the restaurant opens and closes, by name. */
export function weekdayNames(closedWeekdays: number[], locale: string) {
  const format = new Intl.DateTimeFormat(locale, { weekday: 'long', timeZone: 'UTC' })
  // 1 January 2024 was a Monday, the first ISO weekday. Portuguese drops "-feira" in speech.
  const name = (weekday: number) =>
    format.format(new Date(Date.UTC(2024, 0, weekday))).replace('-feira', '')
  const list = (days: number[]) => new Intl.ListFormat(locale).format(days.map(name))

  const open = [1, 2, 3, 4, 5, 6, 7].filter((weekday) => !closedWeekdays.includes(weekday))
  const [first = 1, last = 7] = [open.at(0), open.at(-1)]
  return {
    /** Set when the open days follow each other. */
    range: last - first === open.length - 1 ? { first: name(first), last: name(last) } : undefined,
    open: list(open),
    closed: list(closedWeekdays),
  }
}
