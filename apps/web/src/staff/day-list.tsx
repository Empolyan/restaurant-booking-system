import { useLingui } from '@lingui/react/macro'
import type { ReactNode } from 'react'
import type { Booking } from './api'
import { BookingRow } from './booking-row'
import type { Shown } from './day-screen'
import { isActive } from './service'
import { minutesOf } from './time'
import { useWords } from './words'

const byEnd = (a: Booking, b: Booking) => a.end - b.end

/**
 * Today by what happens next: who is coming, who is here and who is done. Any
 * other day by service, because there is nothing to act on yet, or any more.
 */
export function DayList({ shown }: { shown: Shown }) {
  const { t } = useLingui()
  const words = useWords()
  const { day, now } = shown

  if (Number.isFinite(now)) {
    const seated = day.bookings.filter(({ status }) => status === 'seated').toSorted(byEnd)
    return (
      <div className="grid gap-x-12 gap-y-9 md:grid-cols-2">
        <Arrivals shown={shown} />
        <Group title={t`At the table`} count={seated.length} empty={t`Nobody is at the table.`}>
          <Rows bookings={seated} now={now} />
        </Group>
      </div>
    )
  }
  return (
    <div className="grid gap-x-12 gap-y-9 md:grid-cols-2">
      {day.services.map(({ name, opens, closes }) => {
        const bookings = day.bookings.filter(({ start }) => start >= opens && start < closes)
        return (
          <Group key={name} title={words.service(name)} count={bookings.length} empty={t`No bookings yet.`}>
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
    <Group title={from ? t`To arrive from ${from}` : t`To arrive`} count={coming.length} empty={t`Nobody else is expected.`}>
      {services.map(({ name, bookings }) => (
        <div key={name}>
          {services.length > 1 && <h3 className={`${smallTitle} pt-3`}>{words.service(name)}</h3>}
          <Rows bookings={bookings} now={now} />
        </div>
      ))}
    </Group>
  )
}

/** Who has left, did not come or cancelled today. */
export function Done({ shown: { day, now } }: { shown: Shown }) {
  const { t } = useLingui()
  const done = day.bookings.filter((booking) => !isActive(booking))
  return (
    <Group title={t`Done`} count={done.length} empty={t`Nothing yet.`}>
      <Rows bookings={done} now={now} />
    </Group>
  )
}

const smallTitle = 'font-sans text-[0.9375rem] font-medium tracking-normal text-lime-dim'

interface GroupProps {
  title: string
  count: number
  empty: string
  children: ReactNode
}

function Group({ title, count, empty, children }: GroupProps) {
  return (
    <section>
      <h2 className="flex items-baseline gap-2 border-b border-lime/15 pb-2 font-sans text-lg font-medium tracking-normal">
        {title}
        <span className="font-normal text-lime-dim tabular-nums">{count}</span>
      </h2>
      <div className="pt-2">{count > 0 ? children : <p className="py-2 text-lime-dim">{empty}</p>}</div>
    </section>
  )
}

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
