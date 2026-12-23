import { useLingui } from '@lingui/react/macro'
import type { ReactNode } from 'react'
import type { Booking } from './api'
import { BookingRow } from './booking-row'
import type { Shown } from './day-screen'
import { isActive, isGone } from './service'
import { minutesOf } from './time'
import { useWords } from './words'

/**
 * Today by what happens next: who is coming, who is here and who is done. Any
 * other day by service, because there is nothing to act on yet, or any more.
 */
export function DayList({ shown }: { shown: Shown }) {
  const { t } = useLingui()
  const words = useWords()
  const { day, now } = shown

  if (Number.isFinite(now)) {
    return (
      <div className="grid gap-x-12 gap-y-9 md:grid-cols-2">
        <Arrivals shown={shown} />
        <Seated shown={shown} />
      </div>
    )
  }
  return (
    <div className="grid gap-x-12 gap-y-9 md:grid-cols-2">
      {day.services.map(({ name, opens, closes }) => {
        const bookings = day.bookings.filter(
          (booking) => !isGone(booking) && booking.start >= opens && booking.start < closes,
        )
        const guests = bookings.reduce((sum, { partySize }) => sum + partySize, 0)
        return (
          <Group
            key={name}
            title={words.service(name)}
            summary={guests > 0 && `${words.bookings(bookings.length)}, ${words.people(guests)}`}
          >
            {bookings.length === 0 && <Empty>{t`No bookings yet.`}</Empty>}
            <Rows bookings={bookings} now={now} />
          </Group>
        )
      })}
    </div>
  )
}

/**
 * Who is still to come, from some time on if there is one. The late ones come
 * first by themselves, as their time is the earliest.
 */
export function Arrivals({ shown: { day, now }, from }: { shown: Shown; from?: string }) {
  const { t } = useLingui()
  const words = useWords()
  const coming = day.bookings.filter(
    ({ status, start }) => status === 'confirmed' && (!from || start >= minutesOf(from)),
  )
  const services = day.services
    .map((service) => ({
      ...service,
      bookings: coming.filter(({ start }) => start >= service.opens && start < service.closes),
    }))
    .filter(({ bookings }) => bookings.length > 0)

  return (
    <Group title={from ? t`To arrive from ${from}` : t`To arrive`} summary={coming.length}>
      {coming.length === 0 && (
        <Empty>{from ? t`No bookings from this time on.` : t`Nobody else is expected.`}</Empty>
      )}
      {services.map(({ name, bookings }) => (
        <div key={name}>
          {services.length > 1 && <h3 className={`${smallTitle} pt-3`}>{words.service(name)}</h3>}
          <Rows bookings={bookings} now={now} />
        </div>
      ))}
    </Group>
  )
}

/** Who is at a table now, in the order in which they leave. */
export function Seated({ shown: { day, now } }: { shown: Shown }) {
  const { t } = useLingui()
  const seated = day.bookings
    .filter(({ status }) => status === 'seated')
    .toSorted((a, b) => a.end - b.end)
  return (
    <Group title={t`At the table`} summary={seated.length}>
      {seated.length === 0 && <Empty>{t`Nobody is at the table.`}</Empty>}
      <Rows bookings={seated} now={now} />
    </Group>
  )
}

/** Today, everyone who has left or will not come, the latest first. On other days, who does not come. */
export function Done({ shown: { day, now } }: { shown: Shown }) {
  const { t } = useLingui()
  const isToday = Number.isFinite(now)
  const done = day.bookings.filter((booking) => (isToday ? !isActive(booking) : isGone(booking)))
  return (
    <Group title={isToday ? t`Done` : t`Cancelled and missing`} summary={done.length}>
      {done.length === 0 && <Empty>{isToday ? t`Nothing yet.` : t`None.`}</Empty>}
      <Rows bookings={isToday ? done.reverse() : done} now={now} />
    </Group>
  )
}

const smallTitle = 'font-sans text-[0.9375rem] font-medium tracking-normal text-lime-dim'

interface GroupProps {
  title: string
  summary: ReactNode
  children: ReactNode
}

function Group({ title, summary, children }: GroupProps) {
  return (
    <section>
      <h2 className="flex items-baseline gap-2 border-b border-lime/15 pb-2 font-sans text-lg font-medium tracking-normal">
        {title}
        <span className="font-normal text-lime-dim tabular-nums">{summary}</span>
      </h2>
      <div className="pt-2">{children}</div>
    </section>
  )
}

const Empty = ({ children }: { children: string }) => <p className="py-2 text-lime-dim">{children}</p>

function Rows({ bookings, now }: { bookings: Booking[]; now: number }) {
  return (
    <ul>
      {bookings.map((booking, i) => (
        <BookingRow
          key={booking.id}
          booking={booking}
          now={now}
          time={booking.start === bookings[i - 1]?.start ? undefined : booking.start}
        />
      ))}
    </ul>
  )
}
