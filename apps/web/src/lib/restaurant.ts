import { queryOptions } from '@tanstack/react-query'
import { api } from '../api/client'

export const repositoryUrl = 'https://github.com/Empolyan/restaurant-booking-system'

const daysToLook = 7

/** The first free time for a party in the coming days, or null when all is full. */
export const nextTableQuery = (partySize: number) =>
  queryOptions({
    queryKey: ['next-table', partySize],
    queryFn: async () => {
      const { data: rules } = await api.GET('/api/config')
      if (!rules) throw new Error('Rules unavailable')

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
