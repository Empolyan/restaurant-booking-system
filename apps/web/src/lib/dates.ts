/** Calendar days are written `2027-03-10`. Times are always those of the restaurant. */
const atNoon = (date: string) => new Date(`${date}T12:00:00Z`)

/** ISO weekday: 1 is Monday, 7 is Sunday. */
export const weekdayOf = (date: string) => atNoon(date).getUTCDay() || 7

/** For example "sexta, 8 de janeiro". Portuguese drops "-feira" in speech. */
export const longDay = (date: string, locale: string) =>
  new Intl.DateTimeFormat(locale, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  })
    .format(atNoon(date))
    .replace('-feira', '')

/** For example "sábado, 26/12" or "Sat, 26 Dec". */
export const shortDay = (date: string, locale: string) =>
  new Intl.DateTimeFormat(locale, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(atNoon(date))

/** For example "21 de fevereiro". */
export const dayOfMonth = (date: string, locale: string) =>
  new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(
    atNoon(date),
  )

/** The day and the time of a moment, seen from the restaurant. */
export function localParts(instant: string | Date, timeZone: string) {
  const moment = new Date(instant)
  return {
    date: new Intl.DateTimeFormat('en-CA', { timeZone }).format(moment),
    time: new Intl.DateTimeFormat('en-GB', {
      hour: '2-digit',
      minute: '2-digit',
      timeZone,
    }).format(moment),
  }
}

export const addMinutes = (instant: string, minutes: number) =>
  new Date(new Date(instant).getTime() + minutes * 60_000)
