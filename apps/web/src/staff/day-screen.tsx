import { Trans } from '@lingui/react/macro'
import { useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { useMedia } from '../lib/motion'
import { rulesQuery, type Rules } from '../lib/restaurant'
import type { DashboardSearch } from '../routes/painel.index'
import { dayQuery, type Day } from './api'
import { DayHeader } from './day-header'
import { Arrivals, DayList, Done } from './day-list'
import { FloorPlan } from './floor-plan'
import { dashboardRoute, usePanel } from './navigation'
import { Notices } from './notices'
import { Panel } from './panel'
import { nowOn, useClock } from './time'
import { TopBar, ViewBar } from './top-bar'
import { Trouble } from './trouble'

const phone = '(max-width: 639px)'

/** What every view and panel is about. */
export interface Shown {
  day: Day
  rules: Rules
  now: number
}

export function DayScreen() {
  const search = dashboardRoute.useSearch()
  const clock = useClock()
  const date = search.dia ?? clock.date
  const day = useQuery(dayQuery(date))
  const rules = useQuery(rulesQuery)
  const panel = usePanel()
  const isPhone = useMedia(phone)
  const failed = day.error ?? rules.error

  const isCovered = panel.isOpen && isPhone
  const shown = day.data && rules.data && { day: day.data, rules: rules.data, now: nowOn(date, clock) }

  return (
    <div className="wrap pb-28 sm:pb-12">
      <div inert={isCovered}>
        <TopBar />
      </div>
      <main>
        <div inert={isCovered}>
          <DayHeader
            date={date}
            clock={clock}
            day={day.data}
            updatedAt={day.isError ? day.dataUpdatedAt : undefined}
          />
        </div>
        <Views
          shown={shown}
          isCovered={isCovered}
          trouble={
            failed && (
              <Trouble
                error={failed}
                retry={() => {
                  void day.refetch()
                  void rules.refetch()
                }}
              />
            )
          }
        />
      </main>
      <div inert={isCovered}>
        <ViewBar />
      </div>
      <Notices />
    </div>
  )
}

interface ViewsProps {
  shown: Shown | undefined
  isCovered: boolean
  trouble: ReactNode
}

function Views({ shown, isCovered, trouble }: ViewsProps) {
  const search = dashboardRoute.useSearch()
  const { isOpen } = usePanel()
  const [main, beside] = shown ? viewOf(search, shown) : [trouble]

  return (
    <div
      className={`grid gap-x-12 gap-y-9 ${beside || isOpen ? 'xl:grid-cols-[minmax(0,1fr)_24rem]' : ''}`}
    >
      <div inert={isCovered} className="min-w-0">
        {main}
      </div>
      {beside && (
        // On wide screens the panel takes this place, so that nothing else has to move.
        <div inert={isCovered} className={isOpen ? 'xl:invisible xl:col-start-2 xl:row-start-1' : ''}>
          {beside}
        </div>
      )}
      {isOpen && <Panel shown={shown} />}
    </div>
  )
}

/** A view of the day, and what stands beside it. */
function viewOf({ vista, momento }: DashboardSearch, shown: Shown): [ReactNode, ReactNode?] {
  if (shown.day.closed && shown.day.bookings.length === 0) {
    return [
      <p className="py-10 text-lg">
        <Trans>The restaurant is closed on this day.</Trans>
      </p>,
    ]
  }
  if (vista === 'sala') return [<FloorPlan shown={shown} />, <Arrivals shown={shown} from={momento} />]
  return [<DayList shown={shown} />, Number.isFinite(shown.now) && <Done shown={shown} />]
}
