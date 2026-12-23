import { queryOptions } from '@tanstack/react-query'
import { api } from '../api/client'

/** Fictional on purpose: `.example` can never be a real address. */
export const contact = {
  phone: '+351 000 000 000',
  email: 'mesa@vagar.example',
  street: 'Rua do Faz de Conta, 0',
}

export const repositoryUrl = 'https://github.com/Empolyan/restaurant-booking-system'

/** Opening hours and booking rules, from the server so that they exist only once. */
export const rulesQuery = queryOptions({
  queryKey: ['rules'],
  queryFn: async () => {
    const { data } = await api.GET('/api/config')
    if (!data) throw new Error('Rules unavailable')
    return data
  },
  staleTime: Infinity,
})

/** Today's ISO weekday at the restaurant: 1 is Monday, 7 is Sunday. */
export function weekdayIn(timeZone: string, now = new Date()) {
  const name = new Intl.DateTimeFormat('en', { timeZone, weekday: 'short' }).format(now)
  return ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(name) + 1
}

export function weekdayName(weekday: number, locale: string) {
  // 1 January 2024 was a Monday.
  const day = new Date(Date.UTC(2024, 0, weekday))
  return new Intl.DateTimeFormat(locale, { weekday: 'long', timeZone: 'UTC' }).format(day)
}
