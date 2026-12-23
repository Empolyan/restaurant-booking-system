import { plural } from '@lingui/core/macro'
import { useLingui } from '@lingui/react/macro'
import type { Booking, Service } from './api'
import { situationOf, type TableState } from './service'
import { timeOf } from './time'

export function useWords() {
  const { t } = useLingui()

  const minutes = (count: number) =>
    count < 60
      ? t`${count} min`
      : count % 60 === 0
        ? t`${count / 60} h`
        : t`${Math.floor(count / 60)} h ${count % 60} min`

  return {
    minutes,
    bookings: (count: number) => t`${plural(count, { one: '# booking', other: '# bookings' })}`,
    tables: (count: number) => t`${plural(count, { one: '# table', other: '# tables' })}`,
    takenNow: (count: number) =>
      t`${plural(count, { one: '# table taken now', other: '# tables taken now' })}`,
    people: (count: number) => t`${plural(count, { one: '# person', other: '# people' })}`,
    parties: (count: number) => t`${plural(count, { one: '# party', other: '# parties' })}`,
    seats: (count: number) => t`${plural(count, { one: '# seat', other: '# seats' })}`,
    service: (name: Service['name']) => (name === 'lunch' ? t`Lunch` : t`Dinner`),

    table(kind: TableState['kind']) {
      switch (kind) {
        case 'free':
          return t`Free`
        case 'held':
          return t`Reserved next`
        case 'late':
          return t`Guests late`
        case 'over':
          return t`Past the time`
        case 'seated':
        case 'taken':
          return t`Taken`
      }
    },

    /** How a booking stands, in a few words. */
    situation(booking: Booking, now: number) {
      const { start, end } = booking
      const until = timeOf(end)
      switch (situationOf(booking, now)) {
        case 'late':
          return now >= end ? t`Never marked as arrived` : t`${minutes(now - start)} late`
        case 'over':
          return now === Infinity ? t`Never marked as finished` : t`${minutes(now - end)} past the time`
        case 'seated':
          return t`Seated until ${until}`
        case 'completed':
          return t`Finished`
        case 'cancelled':
          return t`Cancelled`
        case 'no_show':
          return t`Did not come`
        case 'confirmed':
          if (now >= start) return t`Due now`
          return start - now < 60 ? t`In ${minutes(start - now)}` : t`Confirmed`
      }
    },
  }
}
