import { Trans } from '@lingui/react/macro'
import type { Table } from './api'
import { TableDay } from './booking-details'
import type { Shown } from './day-screen'
import { PanelLink, dashboardRoute } from './navigation'
import { PanelFrame } from './panel'
import { shortestStay, startTimes, tableState } from './service'
import { actionStyle } from './style'
import { minutesOf, timeOf } from './time'
import { useWords } from './words'

/** A table that nobody has at the moment. */
export function TableDetails({ table, shown }: { table: Table; shown: Shown }) {
  const words = useWords()
  const { momento } = dashboardRoute.useSearch()
  const { day, rules, now } = shown
  const at = momento === undefined ? undefined : minutesOf(momento)
  const state = tableState(table, day, shortestStay(rules), now, at)
  const start = startTimes(day, rules, 1, now).find(
    ({ time, tables }) =>
      time > (at ?? now) - rules.slotMinutes && tables.some(({ id }) => id === table.id),
  )

  return (
    <PanelFrame title={<Trans>Table {table.id}</Trans>}>
      <p className="text-lg tabular-nums">
        {words.seats(table.seats)}
        {state.kind === 'free' && (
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
      {start && (
        <PanelLink
          panel={{ form: 'nova', mesa: table.id, hora: timeOf(start.time) }}
          className={`self-start ${actionStyle()}`}
        >
          <Trans>Book from {timeOf(start.time)}</Trans>
        </PanelLink>
      )}
      <TableDay table={table.id} shown={shown} />
    </PanelFrame>
  )
}
