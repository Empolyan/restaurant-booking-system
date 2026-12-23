import { Trans, useLingui } from '@lingui/react/macro'
import { useMedia } from '../lib/motion'
import type { Table } from './api'
import { Arrivals, Done, Seated } from './day-list'
import type { Shown } from './day-screen'
import { PanelLink, dashboardRoute } from './navigation'
import { room, tablePlaces, type TablePlace } from './room'
import { RoomDrawing, TableDrawing, lit } from './room-drawing'
import { shortestStay, tableState, type TableState } from './service'
import { minutesOf, timeOf } from './time'
import { TimeStrip } from './time-strip'
import { useWords } from './words'

/** The moment that the room shows. Without one, it is the present. */
function useMoment({ day, now }: Shown) {
  const { momento } = dashboardRoute.useSearch()
  if (momento !== undefined) return minutesOf(momento)
  return Number.isFinite(now) ? undefined : day.services.at(-1)?.opens
}

const statesAt = ({ day, rules, now }: Shown, at: number | undefined) =>
  day.tables.map((table) => ({ table, state: tableState(table, day, shortestStay(rules), now, at) }))

/** Who sits at a table or is about to. Two parties when the second came before the first left. */
const partiesOf = (state: TableState) =>
  state.kind === 'free' ? [] : 'others' in state ? [state.booking, ...state.others] : [state.booking]

/** The room at one moment of the day: the present, or a half hour that someone picks. */
export function FloorPlan({ shown }: { shown: Shown }) {
  const { t } = useLingui()
  const at = useMoment(shown)
  const turned = useMedia('(max-width: 639px)')
  const tables = statesAt(shown, at).flatMap(({ table, state }) => {
    const place = tablePlaces[table.id]
    return place ? [{ table, state, place }] : []
  })

  return (
    <section aria-label={t`Room`} className="flex flex-col gap-5">
      <TimeStrip shown={shown} at={at} />
      <div className="@container relative mx-auto w-full xl:max-w-(--room-width)">
        <RoomDrawing turned={turned}>
          {tables.map(({ table, place, state }) => (
            <TableDrawing
              key={table.id}
              place={place}
              guests={partiesOf(state).reduce((sum, { partySize }) => sum + partySize, 0)}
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
              now={shown.now}
              place={place}
              turned={turned}
            />
          ))}
        </ul>
      </div>
    </section>
  )
}

/** How a table looks: lit when someone sits there, and in ochre when it needs attention. */
const looks: Record<TableState['kind'], { tableClass: string; chairClass: string }> = {
  free: { tableClass: 'fill-night stroke-lime/45', chairClass: '' },
  held: { tableClass: 'fill-carob stroke-lime/70', chairClass: 'stroke-lime' },
  late: { tableClass: 'fill-carob stroke-ochre stroke-3', chairClass: 'stroke-ochre' },
  seated: lit,
  taken: lit,
  over: { tableClass: 'fill-ochre stroke-ochre', chairClass: 'fill-ochre stroke-ochre' },
}

const onDark = 'text-lime'
const onLight = 'text-carob'
const textColour: Record<TableState['kind'], string> = {
  free: onDark,
  held: onDark,
  late: 'text-ochre',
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
  place: TablePlace
  turned: boolean
}

function TableLink({ table, state, now, place, turned }: TableLinkProps) {
  const { t } = useLingui()
  const words = useWords()
  const parties = partiesOf(state)
  const [party] = parties
  const isShared = parties.length > 1

  const line = () => {
    if (isShared) return words.parties(parties.length)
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
  const who = parties.map((booking) => `${booking.name}, ${words.people(booking.partySize)}`).join(', ')
  const label = [`${name}. ${words.table(state.kind)}`, who, line()].filter(Boolean).join(', ')

  return (
    <li>
      <PanelLink
        panel={party && !isShared ? { reserva: party.id } : { mesa: table.id }}
        style={positionOf(place, turned)}
        className={`absolute grid -translate-1/2 place-content-center rounded-2xl text-center leading-tight tabular-nums outline-offset-0 hover:bg-lime/6 aria-[current=page]:outline-2 aria-[current=page]:outline-lime ${textColour[state.kind]}`}
      >
        <span className="sr-only">{label}</span>
        <span
          aria-hidden="true"
          className="text-[0.9375rem] leading-tight font-semibold @3xl:text-lg @3xl:leading-tight @5xl:text-2xl"
        >
          {table.id}
        </span>
        {party && !isShared && (
          <span
            aria-hidden="true"
            // The link is wider than the table, because the chairs belong to it.
            style={{ maxWidth: `calc(${(place.width / room.width) * 100}cqw - 0.75rem)` }}
            className="hidden truncate text-sm leading-tight @3xl:block @5xl:text-base"
          >
            {party.name.split(' ')[0]}
          </span>
        )}
        <span
          aria-hidden="true"
          className="mx-auto max-w-9 text-[0.6875rem] leading-none @3xl:max-w-none @3xl:text-[0.8125rem] @3xl:leading-tight @5xl:text-[0.9375rem]"
        >
          {line()}
        </span>
      </PanelLink>
    </li>
  )
}

/** The same in words: how many tables are free, and who comes and sits. */
export function BesideThePlan({ shown }: { shown: Shown }) {
  const at = useMoment(shown)
  return (
    <div className="flex flex-col gap-8">
      <Legend states={statesAt(shown, at).map(({ state }) => state)} />
      {shown.now === Infinity ? (
        <Done shown={shown} />
      ) : (
        <Arrivals shown={shown} from={at === undefined ? undefined : timeOf(at)} />
      )}
      {at === undefined && <Seated shown={shown} />}
    </div>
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
    <ul className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-lime-dim">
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
