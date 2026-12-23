import { Trans } from '@lingui/react/macro'
import type { Table } from './api'
import { TableDay } from './booking-details'
import type { Shown } from './day-screen'
import { PanelLink, dashboardRoute } from './navigation'
import { PanelFrame } from './panel'
import { shortestStay, startTimes, tableState } from './service'
import { minutesOf, timeOf } from './time'
import { useWords } from './words'

/** A table without a single party to show, and when it can be booked. */
export function TableDetails({ table, shown }: { table: Table; shown: Shown }) {
  const words = useWords()
  const { momento } = dashboardRoute.useSearch()
  const at = momento === undefined ? undefined : minutesOf(momento)
  const { day, rules, now } = shown
  const state = tableState(table, day, shortestStay(rules), now, at)
  const free = startTimes(day, rules, 1, now).filter(({ tables }) =>
    tables.some(({ id }) => id === table.id),
  )

  return (
    <PanelFrame title={<Trans>Table {table.id}</Trans>}>
      <p className="text-lg tabular-nums">
        {words.seats(table.seats)}
        {'others' in state && state.others.length > 0 && `, ${words.parties(state.others.length + 1)}`}
        {state.kind === 'free' && (at !== undefined || Number.isFinite(now)) && (
          <>
            {', '}
            {state.next ? (
              <Trans>free until {timeOf(state.next.start)}</Trans>
            ) : (
              <Trans>free until closing</Trans>
            )}
          </>
        )}
      </p>
      {free.length > 0 && (
        <section className="flex flex-col gap-2">
          <h3 className="font-sans text-base font-medium tracking-normal">
            <Trans>Book this table at</Trans>
          </h3>
          <ul className="grid grid-cols-4 gap-1.5">
            {free.map(({ time }) => (
              <li key={time}>
                <PanelLink
                  panel={{ form: 'nova', mesa: table.id, hora: timeOf(time) }}
                  className={`grid min-h-11 place-items-center rounded-lg border tabular-nums transition-colors hover:border-lime hover:bg-lime hover:text-carob ${time === at ? 'border-lime' : 'border-lime/30'}`}
                >
                  {timeOf(time)}
                </PanelLink>
              </li>
            ))}
          </ul>
        </section>
      )}
      <TableDay table={table.id} shown={shown} />
    </PanelFrame>
  )
}
