import { fromDate, getDayOfWeek, parseDate, toCalendarDate } from '@internationalized/date'
import { useEffect, useState } from 'react'

/** Every time on the dashboard is the time in the restaurant, wherever the visitor is. */
const timeZone = 'Europe/Lisbon'

/** "19:30" as minutes since midnight. */
export function minutesOf(time: string) {
  const [hours = 0, minutes = 0] = time.split(':').map(Number)
  return hours * 60 + minutes
}

export function timeOf(minutes: number) {
  const two = (value: number) => String(value).padStart(2, '0')
  return `${two(Math.floor(minutes / 60))}:${two(minutes % 60)}`
}

export interface Clock {
  date: string
  minutes: number
}

export function clockAt(instant: Date): Clock {
  const local = fromDate(instant, timeZone)
  return { date: toCalendarDate(local).toString(), minutes: local.hour * 60 + local.minute }
}

/** The date and the minute in the restaurant, kept up to date. */
export function useClock() {
  const [clock, setClock] = useState(() => clockAt(new Date()))
  useEffect(() => {
    const update = () =>
      setClock((shown) => {
        const next = clockAt(new Date())
        return next.minutes === shown.minutes && next.date === shown.date ? shown : next
      })
    const timer = setInterval(update, 1000)
    // Timers of a hidden tab run late.
    document.addEventListener('visibilitychange', update)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', update)
    }
  }, [])
  return clock
}

/** The present on some day, in its minutes. Past days are over, and coming days have not begun. */
export const nowOn = (date: string, clock: Clock) =>
  date === clock.date ? clock.minutes : date < clock.date ? Infinity : -Infinity

export const addDays = (date: string, days: number) => parseDate(date).add({ days }).toString()

/** 1 is Monday and 7 is Sunday, as in the rules. */
export const weekdayNumber = (date: string) => getDayOfWeek(parseDate(date), 'pt-PT', 'mon') + 1

/** An instant as the time in the restaurant. */
export const formatTime = (instant: string | number, locale: string) =>
  new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', timeZone }).format(
    new Date(instant),
  )

export const formatMoment = (instant: string, locale: string) =>
  new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit',
    timeZone,
  }).format(new Date(instant))

/** "quarta, 23 de dezembro", with the year unless it is the present one. */
export function formatDate(date: string, locale: string, thisYear: string) {
  return new Intl.DateTimeFormat(locale, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: date.startsWith(thisYear) ? undefined : 'numeric',
    timeZone: 'UTC',
  })
    .format(new Date(`${date}T00:00:00Z`))
    .replace('-feira', '')
}
