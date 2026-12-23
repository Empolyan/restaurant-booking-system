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

/** What someone can book, apart from the opening hours. */
export interface Limits {
  now: Temporal.Instant
  firstDate: Temporal.PlainDate
  lastDate?: Temporal.PlainDate
  earliestStart: Temporal.Instant
}

export const customerLimits = (now: Temporal.Instant): Limits => ({
  ...bookingWindow(now),
  now,
  earliestStart: now.add({ hours: config.minNoticeHours }),
})

/**
 * Staff also enter people at the door, so the slot that is running now counts.
 * It is over the moment the next one starts, hence the extra nanosecond.
 */
export const staffLimits = (now: Temporal.Instant): Limits => ({
  firstDate: bookingWindow(now).firstDate,
  now,
  earliestStart: now.subtract({ minutes: config.slotMinutes }).add({ nanoseconds: 1 }),
})

export const isClosed = (day: Temporal.PlainDate) => config.closedWeekdays.includes(day.dayOfWeek)

/** Why no booking can be made on this date at all, whatever the time. */
export function dateProblem(date: string, { firstDate, lastDate }: Limits) {
  const day = Temporal.PlainDate.from(date)
  if (Temporal.PlainDate.compare(day, firstDate) < 0) return 'too_late'
  if (lastDate && Temporal.PlainDate.compare(day, lastDate) > 0) return 'too_far_ahead'
  if (isClosed(day)) return 'closed'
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

export const startsInTime = (slot: Slot, { earliestStart }: Limits) =>
  Temporal.Instant.compare(slot.startsAt, earliestStart) >= 0
