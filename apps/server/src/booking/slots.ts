import { config } from '../config.ts'

export interface Slot {
  /** Local start time, such as "19:30". */
  time: string
  startsAt: Temporal.Instant
  endsAt: Temporal.Instant
}

export const toLocal = (instant: Temporal.Instant) =>
  instant.toZonedDateTimeISO(config.timezone)

/** The local date and time as the API writes them. */
export function localParts(instant: Temporal.Instant) {
  const local = toLocal(instant).toPlainDateTime()
  return {
    date: local.toPlainDate().toString(),
    time: local.toPlainTime().toString({ smallestUnit: 'minute' }),
  }
}

export function bookingWindow(now: Temporal.Instant) {
  const today = toLocal(now).toPlainDate()
  return { firstDate: today, lastDate: today.add({ days: config.maxDaysAhead }) }
}

/** Why no booking can be made on this date at all, whatever the time. */
export function dateProblem(date: string, now: Temporal.Instant) {
  const day = Temporal.PlainDate.from(date)
  const { firstDate, lastDate } = bookingWindow(now)
  if (Temporal.PlainDate.compare(day, firstDate) < 0) return 'too_late'
  if (Temporal.PlainDate.compare(day, lastDate) > 0) return 'too_far_ahead'
  if (config.closedWeekdays.includes(day.dayOfWeek)) return 'closed'
  return undefined
}

/** All start times of a day. Stepping through instants keeps them right when clocks change. */
export function slotsOn(date: string, partySize: number): Slot[] {
  const duration = config.durations.find(({ maxPartySize }) => partySize <= maxPartySize)
  if (!duration) throw new Error('No duration covers this party size')

  const day = Temporal.PlainDate.from(date)
  const at = (plainTime: string) =>
    day.toZonedDateTime({ timeZone: config.timezone, plainTime }).toInstant()

  return config.services.flatMap((service) => {
    const slots: Slot[] = []
    const closes = at(service.closes)
    let startsAt = at(service.opens)
    let endsAt = startsAt.add({ minutes: duration.minutes })
    while (Temporal.Instant.compare(endsAt, closes) <= 0) {
      slots.push({ time: localParts(startsAt).time, startsAt, endsAt })
      startsAt = startsAt.add({ minutes: config.slotMinutes })
      endsAt = endsAt.add({ minutes: config.slotMinutes })
    }
    return slots
  })
}

export function hasEnoughNotice(slot: Slot, now: Temporal.Instant) {
  const earliest = now.add({ hours: config.minNoticeHours })
  return Temporal.Instant.compare(slot.startsAt, earliest) >= 0
}
