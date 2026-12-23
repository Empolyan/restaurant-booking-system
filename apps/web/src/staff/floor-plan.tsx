import { Trans, useLingui } from '@lingui/react/macro'
import { useMedia } from '../lib/motion'
import type { Table } from './api'
import type { Shown } from './day-screen'
import { PanelLink, dashboardRoute } from './navigation'
import { room, tablePlaces, type TablePlace } from './room'
import { RoomDrawing, TableDrawing } from './room-drawing'
import { shortestStay, tableState, type TableState } from './service'
import { minutesOf, timeOf } from './time'
import { TimeStrip } from './time-strip'
import { useWords } from './words'

/** The room at one moment of the day: the present, or a half hour that someone picks. */
export function FloorPlan({ shown }: { shown: Shown }) {
  const { t } = useLingui()
  const { day, rules, now } = shown
  const { momento } = dashboardRoute.useSearch()
  const turned = useMedia('(max-width: 639px)')

  const isToday = Number.isFinite(now)
  const firstService = day.services.at(-1)
  const picked = momento === undefined ? undefined : minutesOf(momento)
  const at = picked ?? (isToday ? undefined : firstService?.opens)
  const shortest = shortestStay(rules)
  const tables = day.tables.flatMap((table) => {
    const place = tablePlaces[table.id]
    return place ? [{ table, place, state: tableState(table, day, shortest, now, at) }] : []
  })

  return (
    <section aria-label={t`Room`} className="flex flex-col gap-5">
      <TimeStrip shown={shown} at={at} />
      <div className="@container relative">
        <RoomDrawing turned={turned}>
          {tables.map(({ table, place, state }) => (
            <TableDrawing
              key={table.id}
              place={place}
              guests={'booking' in state ? state.booking.partySize : 0}
              {...looks[state.kind]}
            />
          ))}
        </RoomDrawing>
        <ul>
          {tables.map(({ table, place, state }) => (
            <TableLink
              key={table.id}
              table={table}
              state={state}
              now={now}
              position={positionOf(place, turned)}
            />
          ))}
        </ul>
      </div>
      <Legend states={tables.map(({ state }) => state)} />
    </section>
  )
}

/** How a table looks. Taken tables are lit, and only what needs attention is warm. */
const looks: Record<TableState['kind'], { tableClass: string; chairClass: string }> = {
  free: { tableClass: 'fill-night stroke-lime/45', chairClass: '' },
  held: { tableClass: 'fill-carob stroke-lime/70', chairClass: 'stroke-lime' },
  late: { tableClass: 'fill-ochre stroke-ochre', chairClass: 'stroke-ochre' },
  seated: { tableClass: 'fill-lime-dim stroke-lime-dim', chairClass: 'fill-lime-dim stroke-lime-dim' },
  taken: { tableClass: 'fill-lime-dim stroke-lime-dim', chairClass: 'fill-lime-dim stroke-lime-dim' },
  over: { tableClass: 'fill-ochre stroke-ochre', chairClass: 'fill-ochre stroke-ochre' },
}

const onDark = 'text-lime'
const onLight = 'text-carob'
const textColour: Record<TableState['kind'], string> = {
  free: onDark,
  held: onDark,
  late: onLight,
  seated: onLight,
  taken: onLight,
  over: onLight,
}

/** Where a table lies in its picture, in percent. Matches the turn of the drawing. */
function positionOf({ x, y, width, depth, chairs }: TablePlace, turned: boolean) {
  const reach = (along: 'x' | 'y', half: number) =>
    2 * Math.max(half, ...chairs.map((chair) => Math.abs(chair[along]) + 12))
  const [across, down] = [reach('x', width / 2), reach('y', depth / 2)]
  const share = (part: number, whole: number) => `${(part / whole) * 100}%`
  return turned
    ? {
        left: share(room.height - y, room.height),
        top: share(x, room.width),
        width: share(down, room.height),
        height: share(across, room.width),
      }
    : {
        left: share(x, room.width),
        top: share(y, room.height),
        width: share(across, room.width),
        height: share(down, room.height),
      }
}

interface TableLinkProps {
  table: Table
  state: TableState
  now: number
  position: ReturnType<typeof positionOf>
}

function TableLink({ table, state, now, position }: TableLinkProps) {
  const { t } = useLingui()
  const words = useWords()
  const booking = 'booking' in state ? state.booking : undefined
  const firstName = booking?.name.split(' ')[0]

  const line = () => {
    switch (state.kind) {
      case 'free':
        return state.next && t`until ${timeOf(state.next.start)}`
      case 'held':
        return timeOf(state.booking.start)
      case 'late':
        return `+${words.minutes(now - state.booking.start)}`
      case 'over':
        return `+${words.minutes(now - state.booking.end)}`
      case 'seated':
      case 'taken':
        return t`until ${timeOf(state.booking.end)}`
    }
  }
  const name = `${t`Table ${table.id}`}, ${words.seats(table.seats)}`
  const label = booking
    ? `${name}. ${words.table(state.kind)}: ${booking.name}, ${words.people(booking.partySize)}, ${line()}`
    : `${name}. ${words.table(state.kind)} ${line() ?? ''}`

  return (
    <li>
      <PanelLink
        panel={booking ? { reserva: booking.id } : { mesa: table.id }}
        aria-label={label}
        style={position}
        className={`absolute grid -translate-1/2 place-content-center rounded-2xl text-center leading-tight tabular-nums outline-offset-0 hover:bg-lime/6 aria-[current=page]:outline-2 aria-[current=page]:outline-lime ${textColour[state.kind]}`}
      >
        <span className="text-[0.9375rem] leading-tight font-semibold @3xl:text-lg @3xl:leading-tight">{table.id}</span>
        {firstName && <span className="hidden text-sm leading-tight @3xl:block">{firstName}</span>}
        <span className="mx-auto max-w-9 text-[0.6875rem] leading-none @3xl:max-w-none @3xl:text-[0.8125rem] @3xl:leading-tight">
          {line()}
        </span>
      </PanelLink>
    </li>
  )
}

function Legend({ states }: { states: TableState[] }) {
  const words = useWords()
  const count = (...kinds: TableState['kind'][]) =>
    states.filter(({ kind }) => kinds.includes(kind)).length
  const entries = [
    { kind: 'free' as const, tables: count('free') },
    { kind: 'held' as const, tables: count('held') },
    { kind: 'seated' as const, tables: count('seated', 'taken') },
    { kind: 'late' as const, tables: count('late') },
    { kind: 'over' as const, tables: count('over') },
  ]
  return (
    <ul className="flex flex-wrap gap-x-7 gap-y-2 text-sm text-lime-dim">
      {entries
        .filter(({ kind, tables }) => tables > 0 || kind === 'free')
        .map(({ kind, tables }) => (
          <li key={kind} className="flex items-center gap-2">
            <svg aria-hidden="true" viewBox="0 0 16 16" className="size-4" strokeWidth="1.5">
              <rect x="1" y="1" width="14" height="14" rx="3" className={looks[kind].tableClass} />
            </svg>
            <span>
              <Trans>
                {words.table(kind)}: <span className="text-lime tabular-nums">{tables}</span>
              </Trans>
            </span>
          </li>
        ))}
    </ul>
  )
}
