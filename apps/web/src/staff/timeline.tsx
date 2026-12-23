import { Trans, useLingui } from '@lingui/react/macro'
import { useEffect, useRef, type CSSProperties } from 'react'
import { Toolbar } from 'react-aria-components'
import type { Booking, Service, Table } from './api'
import type { Shown } from './day-screen'
import { Icon } from './icon'
import { PanelLink, dashboardRoute } from './navigation'
import { isGone, situationOf, startTimes } from './service'
import { situationLook } from './table-mark'
import { timeOf } from './time'
import { useWords } from './words'

/** The space between lunch and dinner, as if it were this many minutes. */
const breakMinutes = 35

/** Every table of the day as a row, from the first to the last hour. */
export function Timeline({ shown }: { shown: Shown }) {
  const { t } = useLingui()
  const { day, rules, now } = shown
  const { reserva, mesa, hora } = dashboardRoute.useSearch()
  const box = useRef<HTMLDivElement>(null)
  const place = scaleOf(day.services)
  // The shortest stay fits wherever a longer one does.
  const starts = startTimes(day, rules, 1, now)

  // The panel leaves less room, and what it is about should not be behind the edge.
  useEffect(() => {
    box.current
      ?.querySelector('[data-entry][aria-current=page]')
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [reserva, mesa, hora])

  return (
    <section
      ref={box}
      aria-label={t`Timeline`}
      className="scroll-pl-(--tables) overflow-x-auto pb-3 [--tables:6.5rem]"
    >
      {/* It keeps its width when the panel opens, so that nothing moves away from the pointer. */}
      <div className="relative w-full min-w-2xl xl:min-w-[calc(min(100vw-2*clamp(1.25rem,4.4vw,5rem),120rem)-1.25rem)]">
        <Hours services={day.services} place={place} now={now} />
        <Present now={now} services={day.services} place={place} />
        <ul className="relative">
          {day.tables.map((table) => (
            <Row
              key={table.id}
              table={table}
              shown={shown}
              place={place}
              starts={starts
                .filter(({ tables }) => tables.some(({ id }) => id === table.id))
                .map(({ time }) => time)}
            />
          ))}
        </ul>
      </div>
    </section>
  )
}

type Place = (from: number, to?: number) => CSSProperties

/** Turns times of the day into positions across the page, in percent. */
function scaleOf(services: Service[]): Place {
  const length = (service: Service) => service.closes - service.opens
  const whole =
    services.reduce((sum, service) => sum + length(service), 0) + breakMinutes * (services.length - 1)

  function position(time: number) {
    let before = 0
    for (const service of services) {
      if (time <= service.closes) {
        // Between two services, the nearest edge.
        return ((before + Math.max(0, time - service.opens)) / whole) * 100
      }
      before += length(service) + breakMinutes
    }
    return 100
  }
  return (from, to) => ({
    left: `${position(from)}%`,
    width: to === undefined ? undefined : `${position(to) - position(from)}%`,
  })
}

function Hours({ services, place, now }: { services: Service[]; place: Place; now: number }) {
  const words = useWords()
  return (
    <div aria-hidden="true" className="relative ml-(--tables) h-13 tabular-nums">
      {services.map(({ name, opens, closes }) => (
        <div key={name}>
          <span className="absolute font-medium" style={place(opens)}>
            {words.service(name)}
          </span>
          {hoursOf(opens, closes).map((time) => (
            <span
              key={time}
              // The present time takes the place of an hour next to it.
              className={`absolute bottom-1.5 text-sm text-lime-dim not-nth-2:-translate-x-1/2 ${
                Math.abs(time - now) < 20 ? 'invisible' : ''
              }`}
              style={place(time)}
            >
              {timeOf(time)}
            </span>
          ))}
        </div>
      ))}
    </div>
  )
}

const hoursOf = (opens: number, closes: number) =>
  Array.from({ length: Math.ceil((closes - opens) / 60) }, (_, i) => opens + i * 60)

interface RowProps {
  table: Table
  shown: Shown
  place: Place
  /** When a new booking can start at this table. */
  starts: number[]
}

/** A table and its day. The arrow keys move along the row, and Tab goes to the next one. */
function Row({ table, shown: { day, rules, now }, place, starts }: RowProps) {
  const { t } = useLingui()
  const words = useWords()
  const entries = [
    ...starts.map((time) => ({ time, booking: undefined })),
    ...day.bookings
      .filter((booking) => booking.tableId === table.id && !isGone(booking))
      .map((booking) => ({ time: booking.start, booking })),
  ].toSorted((a, b) => a.time - b.time)

  return (
    <li className="border-t border-lime/10 last:border-b">
      <Toolbar aria-label={t`Table ${table.id}`} className="flex h-(--row)">
        <PanelLink
          panel={{ mesa: table.id }}
          className="sticky left-0 z-10 flex w-(--tables) shrink-0 items-center bg-night gap-2.5 text-sm text-lime-dim transition-colors -outline-offset-2 hover:text-lime"
        >
          <span className="w-6 text-right text-base font-semibold text-lime tabular-nums">
            <span className="sr-only">{t`Table ${table.id}`}</span>
            <span aria-hidden="true">{table.id}</span>
          </span>
          {words.seats(table.seats)}
        </PanelLink>
        <div className="relative flex-1">
          {day.services.map(({ name, opens, closes }) => (
            <div key={name} className="absolute inset-y-0 bg-lime/4" style={place(opens, closes)}>
              {hoursOf(opens, closes)
                .slice(1)
                .map((time) => (
                  <span
                    key={time}
                    className="absolute inset-y-0 border-l border-lime/8"
                    style={{ left: `${((time - opens) / (closes - opens)) * 100}%` }}
                  />
                ))}
            </div>
          ))}
          {entries.map(({ time, booking }) =>
            booking ? (
              <Bar
                key={booking.id}
                booking={booking}
                now={now}
                style={place(time, stillThere(booking, now))}
              />
            ) : (
              <PanelLink
                key={time}
                panel={{ form: 'nova', mesa: table.id, hora: timeOf(time) }}
                data-entry
                aria-label={t`New booking at ${timeOf(time)}`}
                style={place(time, time + rules.slotMinutes)}
                className="absolute inset-y-1 flex items-center justify-center rounded-md border border-lime/60 text-sm opacity-0 outline-offset-0 hover:opacity-100 focus-visible:opacity-100 aria-[current=page]:opacity-100"
              >
                {timeOf(time)}
              </PanelLink>
            ),
          )}
        </div>
      </Toolbar>
    </li>
  )
}

/** Guests who stay longer keep their table until they leave. */
const stillThere = (booking: Booking, now: number) =>
  situationOf(booking, now) === 'over' && now !== Infinity ? Math.max(booking.end, now) : booking.end

function Bar({ booking, now, style }: { booking: Booking; now: number; style: CSSProperties }) {
  const words = useWords()
  const people = words.people(booking.partySize)
  const label = [
    `${timeOf(booking.start)}, ${booking.name}`,
    people,
    words.situation(booking, now),
    booking.notes,
  ]
  return (
    <PanelLink
      panel={{ reserva: booking.id }}
      data-entry
      style={style}
      className={`absolute inset-y-1 flex items-center gap-2 rounded-md border px-2.5 text-[0.9375rem] outline-offset-0 aria-[current=page]:outline-2 aria-[current=page]:outline-lime ${situationLook[situationOf(booking, now)]}`}
    >
      <span className="sr-only">{label.filter(Boolean).join(', ')}</span>
      <span aria-hidden="true" className="min-w-0 truncate font-medium">{booking.name}</span>
      <span aria-hidden="true" className="shrink-0 text-sm tabular-nums opacity-85">
        <span className="xl:hidden">{booking.partySize}</span>
        <span className="max-xl:hidden">{people}</span>
      </span>
      {booking.hasNotes && <Icon name="note" className="ml-auto size-4" />}
    </PanelLink>
  )
}

/** The present as a line behind the bookings, while the restaurant is open. */
function Present({ now, services, place }: { now: number; services: Service[]; place: Place }) {
  if (!services.some(({ opens, closes }) => now >= opens && now <= closes)) return null
  return (
    <div className="pointer-events-none absolute inset-y-0 right-0 left-(--tables)">
      <div className="absolute inset-y-0" style={place(now)}>
        <span className="absolute top-6 -translate-x-1/2 rounded-md bg-lime px-1.5 text-sm font-medium text-carob tabular-nums">
          <span className="sr-only">
            <Trans>Now</Trans>{' '}
          </span>
          {timeOf(now)}
        </span>
        <span className="absolute top-12 bottom-0 border-l border-lime" />
      </div>
    </div>
  )
}
