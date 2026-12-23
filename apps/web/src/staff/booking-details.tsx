import { Trans, useLingui } from '@lingui/react/macro'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Button } from 'react-aria-components'
import { intlLocale } from '../i18n'
import type { Booking, Status } from './api'
import { BookingRow } from './booking-row'
import type { Shown } from './day-screen'
import { Icon } from './icon'
import { PanelLink } from './navigation'
import { PanelFrame } from './panel'
import { lastPress } from './press-guard'
import { situationOf } from './service'
import { useStatusChange } from './status-change'
import { actionStyle } from './style'
import { TableMark } from './table-mark'
import { formatMoment, timeOf } from './time'
import { useWords } from './words'

export function BookingDetails({ booking, shown }: { booking: Booking; shown: Shown }) {
  const { t, i18n } = useLingui()
  const words = useWords()
  const { day, now } = shown
  const situation = situationOf(booking, now)
  const seats = day.tables.find(({ id }) => id === booking.tableId)?.seats
  const canChange = booking.status === 'confirmed' || booking.status === 'seated'
  const nothing = t`None`

  return (
    <PanelFrame title={booking.name}>
      <p
        className={`flex items-center gap-3 text-lg font-medium ${situation === 'late' || situation === 'over' ? 'text-ochre' : ''}`}
      >
        <TableMark table={booking.tableId} situation={situation} />
        {words.situation(booking, now)}
      </p>

      {booking.hasNotes && (
        <p className="flex gap-3 rounded-xl bg-lime/10 px-4 py-3 text-lg leading-snug font-medium">
          <Icon name="note" className="mt-0.5 size-5" />
          <span className="min-w-0 whitespace-pre-line [overflow-wrap:anywhere]">
            {booking.notes ?? t`Has notes that the demo does not show`}
          </span>
        </p>
      )}

      <NextSteps booking={booking} now={now} />

      {booking.contactHidden && (
        <p className="text-lime-dim">
          <Trans>
            A visitor made this booking. The demo shows only the initials and hides the contacts.
          </Trans>
        </p>
      )}

      <dl className="grid grid-cols-[6rem_minmax(0,1fr)] gap-x-4 gap-y-2.5 border-t border-lime/15 pt-5 [&_dt]:text-lime-dim">
        <dt>
          <Trans>People</Trans>
        </dt>
        <dd className="tabular-nums">{booking.partySize}</dd>
        <dt>
          <Trans>Time</Trans>
        </dt>
        <dd className="tabular-nums">
          <Trans>
            {timeOf(booking.start)} to {timeOf(booking.end)}
          </Trans>
        </dd>
        <dt>
          <Trans>Table</Trans>
        </dt>
        <dd className="tabular-nums">
          {booking.tableId}
          {seats !== undefined && <span className="text-lime-dim">, {words.seats(seats)}</span>}
        </dd>
        <dt>
          <Trans>Phone</Trans>
        </dt>
        <dd className="tabular-nums">
          <Contact scheme="tel" value={booking.phone} isHidden={booking.contactHidden}>
            {nothing}
          </Contact>
        </dd>
        <dt>
          <Trans>Email</Trans>
        </dt>
        <dd className="[overflow-wrap:anywhere]">
          <Contact scheme="mailto" value={booking.email} isHidden={booking.contactHidden}>
            {nothing}
          </Contact>
        </dd>
        <dt>
          <Trans>Language</Trans>
        </dt>
        <dd>{booking.locale === 'pt' ? t`Portuguese` : t`English`}</dd>
        <dt>
          <Trans>Code</Trans>
        </dt>
        <dd>{booking.code}</dd>
        <dt>
          <Trans>Booked on</Trans>
        </dt>
        <dd className="tabular-nums">{formatMoment(booking.createdAt, intlLocale(i18n.locale))}</dd>
      </dl>

      {canChange && (
        <PanelLink
          panel={{ reserva: booking.id, form: 'mudar' }}
          className={`self-start ${actionStyle('quiet')}`}
        >
          <Trans>Change booking</Trans>
        </PanelLink>
      )}

      <TableDay table={booking.tableId} shown={shown} except={booking.id} />
    </PanelFrame>
  )
}

function Contact({
  scheme,
  value,
  isHidden,
  children,
}: {
  scheme: 'tel' | 'mailto'
  value: string | null
  isHidden: boolean
  children: ReactNode
}) {
  if (value === null) return <span className="text-lime-dim">{children}</span>
  if (isHidden) return <span className="text-lime-dim">{value}</span>
  return (
    <a
      href={`${scheme}:${value.replaceAll(' ', '')}`}
      className="underline decoration-lime/35 underline-offset-4 transition-colors hover:decoration-lime"
    >
      {value}
    </a>
  )
}

/** The other bookings of a table on the same day. */
export function TableDay({ table, shown, except }: { table: number; shown: Shown; except?: number }) {
  const others = shown.day.bookings.filter(
    ({ id, tableId }) => tableId === table && id !== except,
  )
  if (others.length === 0) return null
  return (
    <section className="border-t border-lime/15 pt-5">
      <h3 className="pb-1 font-sans text-base font-medium tracking-normal text-lime-dim">
        {except === undefined ? (
          <Trans>Table {table} on this day</Trans>
        ) : (
          <Trans>Also at table {table} on this day</Trans>
        )}
      </h3>
      <ul>
        {others.map((booking) => (
          <BookingRow key={booking.id} booking={booking} now={shown.now} time={booking.start} />
        ))}
      </ul>
    </section>
  )
}

/** In the order in which they usually happen. */
const steps: Status[] = ['seated', 'completed', 'confirmed', 'no_show', 'cancelled']

/** What can happen to the booking now. The likely step comes first and is the only bright one. */
function NextSteps({ booking, now }: { booking: Booking; now: number }) {
  const { t } = useLingui()
  const change = useStatusChange()
  const [asked, setAsked] = useState<Status>()
  const box = useRef<HTMLDivElement>(null)
  const { status: current, allowedStatuses, start, end } = booking

  const possible = steps.filter((status) => {
    if (!allowedStatuses.includes(status)) return false
    // Nobody arrives days early, or fails to come before the time.
    if (status === 'seated') return now !== -Infinity
    return status !== 'no_show' || now >= start
  })

  // The next steps come with the answer of the API, in the place of the one that was pressed.
  const holdPress = useRef<() => void>(undefined)
  const shown = `${asked} ${possible.join(' ')}`
  useEffect(() => holdPress.current?.(), [shown])

  if (possible.length === 0) return null

  const isActive = current === 'confirmed' || current === 'seated'
  const names: Record<Status, string> = {
    seated: isActive ? t`Arrived` : t`Back at the table`,
    completed: t`Left`,
    confirmed: isActive ? t`Not here yet` : t`Expect again`,
    no_show: t`Did not come`,
    cancelled: t`Cancel booking`,
  }
  /** Once the time is over the API does not take these back, so they need a second press. */
  const isFinal = (status: Status) =>
    (status === 'no_show' || status === 'cancelled') && now >= end

  function choose(status: Status) {
    if (change.isPending) return
    holdPress.current = lastPress()
    if (isFinal(status) && asked !== status) return setAsked(status)
    goBack()
    change.mutate({ booking, status })
  }

  /** The button that was pressed goes away, so the focus moves to what comes instead. */
  function goBack() {
    if (asked) box.current?.focus()
    setAsked(undefined)
  }

  if (asked) {
    return (
      <div
        ref={box}
        tabIndex={-1}
        role="group"
        aria-labelledby="sure"
        className="flex flex-col gap-4 outline-none"
      >
        <p id="sure">
          <Trans>The time of this booking is over, so this cannot be undone.</Trans>
        </p>
        <div className="flex flex-wrap gap-2">
          <Button autoFocus className={actionStyle()} onPress={() => choose(asked)}>
            {names[asked]}
          </Button>
          <Button className={actionStyle('quiet')} onPress={goBack}>
            <Trans>Go back</Trans>
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div ref={box} tabIndex={-1} className="flex flex-wrap gap-2 outline-none">
      {possible.map((status, i) => (
        <Button
          key={status}
          className={actionStyle(isActive && i === 0 && status !== 'cancelled' ? 'primary' : 'quiet')}
          onPress={() => choose(status)}
        >
          {names[status]}
        </Button>
      ))}
    </div>
  )
}
