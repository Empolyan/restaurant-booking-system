import { queryOptions } from '@tanstack/react-query'
import { api } from '../api/client'

export const repositoryUrl = 'https://github.com/Empolyan/restaurant-booking-system'

/** Fictional on purpose: `.example` can never be a real address. */
export const contact = {
  phone: '+351 000 000 000',
  email: 'mesa@vagar.example',
  street: 'Rua do Faz de Conta, 0',
}

/** Opening hours and booking rules, from the server so that they exist only once. */
export const rulesQuery = queryOptions({
  queryKey: ['rules'],
  queryFn: async () => {
    const { data } = await api.GET('/api/config')
    if (!data) throw new Error('Rules unavailable')
    return data
  },
  staleTime: 60_000,
})
export type Rules = Awaited<ReturnType<NonNullable<typeof rulesQuery.queryFn>>>

const daysToLook = 7

/** The first free time for a party in the coming days, or null when all is full. */
export const nextTableQuery = (partySize: number) =>
  queryOptions({
    queryKey: ['next-table', partySize],
    queryFn: async ({ client }) => {
      const rules = await client.fetchQuery(rulesQuery)
      const day = new Date(`${rules.bookingWindow.firstDate}T12:00:00Z`)
      for (let daysAhead = 0; daysAhead < daysToLook; daysAhead++) {
        const date = day.toISOString().slice(0, 10)
        const { data } = await api.GET('/api/availability', { params: { query: { date, partySize } } })
        if (!data) throw new Error('Availability unavailable')
        const [slot] = data.slots
        if (slot) return { date, daysAhead, time: slot.time }
        day.setUTCDate(day.getUTCDate() + 1)
      }
      return null
    },
    staleTime: 60_000,
  })

/** "today", "tomorrow", or the weekday. */
export function dayName(date: string, daysAhead: number, locale: string) {
  if (daysAhead < 2) {
    return new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }).format(daysAhead, 'day')
  }
  return new Intl.DateTimeFormat(locale, { weekday: 'long', timeZone: 'UTC' }).format(
    new Date(`${date}T12:00:00Z`),
  )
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
