import { Trans, useLingui } from '@lingui/react/macro'
import { Button } from 'react-aria-components'
import type { Booking } from './api'
import { Icon } from './icon'
import { PanelLink } from './navigation'
import { isGone, situationOf, type Situation } from './service'
import { useStatusChange } from './status-change'
import { TableMark } from './table-mark'
import { timeOf } from './time'
import { useWords } from './words'

/** From this many minutes before a booking, its guests can be let in with one press. */
const doorOpensMinutes = 30

const tone: Partial<Record<Situation, string>> = {
  late: 'font-medium text-ochre',
  over: 'font-medium text-ochre',
  seated: 'text-lime',
}

interface BookingRowProps {
  booking: Booking
  now: number
  /** The time on the left. A row at the same time as the one above leaves it out. */
  time?: number
}

/** One booking in a list. All of it opens the details, except the button at the end. */
export function BookingRow({ booking, now, time }: BookingRowProps) {
  const { t } = useLingui()
  const words = useWords()
  const change = useStatusChange()
  const situation = situationOf(booking, now)
  const gone = isGone(booking)

  // That a booking is confirmed goes without saying.
  const isFarOff = situation === 'confirmed' && booking.start - now >= 60
  const arriving =
    booking.status === 'confirmed' &&
    now >= booking.start - doorOpensMinutes &&
    now < booking.end

  return (
    <li
      data-booking={booking.id}
      className="relative -mx-3 grid grid-cols-[3.25rem_2.25rem_minmax(0,1fr)_auto] items-center gap-x-3 rounded-lg px-3 py-2 transition-colors hover:bg-lime/6 has-aria-[current=page]:bg-lime/10"
    >
      <span className={`self-start pt-1.5 font-medium tabular-nums ${gone ? 'text-lime-dim' : ''}`}>
        {time !== undefined && timeOf(time)}
      </span>
      <TableMark table={booking.tableId} situation={situation} />
      <div className="min-w-0 leading-snug">
        <PanelLink
          panel={{ reserva: booking.id }}
          className={`line-clamp-2 font-medium [overflow-wrap:anywhere] after:absolute after:inset-0 after:rounded-lg ${gone ? 'text-lime-dim line-through' : ''}`}
        >
          {time === undefined && <span className="sr-only">{timeOf(booking.start)} </span>}
          {booking.name}
        </PanelLink>
        <p className="flex flex-wrap gap-x-3 text-[0.9375rem] text-lime-dim tabular-nums">
          <span className="whitespace-nowrap">{words.people(booking.partySize)}</span>
          {!isFarOff && <span className={tone[situation]}>{words.situation(booking, now)}</span>}
          {booking.isNew && (
            <span className="font-medium text-ochre">
              <Trans>New</Trans>
            </span>
          )}
        </p>
      </div>
      {arriving && booking.allowedStatuses.includes('seated') && (
        <QuickButton onPress={() => change.mutate({ booking, status: 'seated' })} name={booking.name}>
          <Trans>Arrived</Trans>
        </QuickButton>
      )}
      {situation === 'over' && booking.allowedStatuses.includes('completed') && (
        <QuickButton onPress={() => change.mutate({ booking, status: 'completed' })} name={booking.name}>
          <Trans>Left</Trans>
        </QuickButton>
      )}
      {booking.hasNotes && !gone && (
        <p className="col-start-3 col-end-5 mt-1 flex w-fit max-w-full gap-1.5 rounded-md bg-lime/10 py-1 pr-2.5 pl-1.5 text-[0.9375rem] font-medium">
          <Icon name="note" className="mt-0.5 size-4" />
          <span className="line-clamp-2 min-w-0 [overflow-wrap:anywhere]">
            {booking.notes ?? t`Has notes`}
          </span>
        </p>
      )}
    </li>
  )
}

function QuickButton({
  name,
  onPress,
  children,
}: {
  name: string
  onPress: () => void
  children: React.ReactNode
}) {
  return (
    <Button
      onPress={onPress}
      className="relative min-h-11 cursor-pointer max-[359px]:col-start-3 max-[359px]:mt-2 max-[359px]:justify-self-start rounded-full border border-lime/45 px-4 font-medium transition-colors hover:border-lime hover:bg-lime hover:text-carob"
    >
      {children}
      <span className="sr-only"> {name}</span>
    </Button>
  )
}
