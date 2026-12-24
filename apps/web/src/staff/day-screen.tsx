import { Trans } from '@lingui/react/macro'
import { useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { useMedia } from '../lib/motion'
import { rulesQuery, type Rules } from '../lib/restaurant'
import type { DashboardSearch } from './search'
import { dayQuery, sessionQuery, type Day } from './api'
import { DayHeader } from './day-header'
import { DayList, Done } from './day-list'
import { BesideThePlan, FloorPlan } from './floor-plan'
import { useFocusAfterChange } from './focus'
import { dashboardRoute, usePanel } from './navigation'
import { Loading } from './loading'
import { Notices } from './notices'
import { Panel } from './panel'
import { usePressGuard } from './press-guard'
import { useRest } from './rest'
import { nowOn, useClock } from './time'
import { Timeline } from './timeline'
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
  const { data: session } = useQuery(sessionQuery)
  const panel = usePanel()
  useFocusAfterChange(day.data)
  usePressGuard()
  const isPaused = useRest(session?.user.role === 'demo')
  const isPhone = useMedia(phone)
  const failed = day.error ?? rules.error

  const isCovered = panel.isOpen && isPhone
  const shown = day.data && rules.data && { day: day.data, rules: rules.data, now: nowOn(date, clock) }

  return (
    <div className="wrap pb-28 sm:pb-12">
      <div inert={isCovered}>
        <TopBar />
      </div>
      <main tabIndex={-1} className="outline-none">
        <div inert={isCovered}>
          <DayHeader
            date={date}
            clock={clock}
            day={day.data}
            updatedAt={(day.isError && session) || isPaused ? day.dataUpdatedAt : undefined}
            isPaused={isPaused}
          />
        </div>
        <Views
          date={date}
          rules={rules.data}
          shown={shown}
          isCovered={isCovered}
          isPhone={isPhone}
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
  date: string
  rules: Rules | undefined
  shown: Shown | undefined
  isCovered: boolean
  isPhone: boolean
  trouble: ReactNode
}

function Views({ date, rules, shown, isCovered, isPhone, trouble }: ViewsProps) {
  const { vista } = dashboardRoute.useSearch()
  const { isOpen } = usePanel()
  // The timeline needs width, so phones show the list instead.
  const view = vista === 'linha' && isPhone ? undefined : vista
  const [main, beside] = shown ? viewOf(view, shown) : [trouble ?? <Loading view={view} />]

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
      {isOpen && <Panel date={date} rules={rules} shown={shown} />}
    </div>
  )
}

/** A view of the day, and what stands beside it. */
function viewOf(vista: DashboardSearch['vista'], shown: Shown): [ReactNode, ReactNode?] {
  if (shown.day.closed && shown.day.bookings.length === 0) {
    return [
      <p className="py-10 text-lg">
        <Trans>The restaurant is closed on this day.</Trans>
      </p>,
    ]
  }
  if (vista === 'linha') return [<Timeline shown={shown} />]
  if (vista === 'sala') return [<FloorPlan shown={shown} />, <BesideThePlan shown={shown} />]
  return [<DayList shown={shown} />, <Done shown={shown} />]
}
