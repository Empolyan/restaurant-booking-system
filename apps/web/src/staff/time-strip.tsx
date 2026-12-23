import { Trans, useLingui } from '@lingui/react/macro'
import { useEffect, useRef } from 'react'
import { Radio, RadioGroup } from 'react-aria-components'
import type { Shown } from './day-screen'
import { dashboardRoute } from './navigation'
import { shortestStay, tableState } from './service'
import { timeOf } from './time'
import { useWords } from './words'

const present = 'now'

/** Picks the moment that the room shows, and tells how full every half hour is. */
export function TimeStrip({ shown, at }: { shown: Shown; at: number | undefined }) {
  const { t } = useLingui()
  const { day, rules, now } = shown
  const navigate = dashboardRoute.useNavigate()
  const strip = useRef<HTMLDivElement>(null)
  const isToday = Number.isFinite(now)
  const value = at === undefined ? present : String(at)

  // On narrow screens the strip is longer than the screen, so the chosen time comes to the middle.
  useEffect(() => {
    const box = strip.current
    const chosen = box?.querySelector<HTMLElement>('[data-selected]')
    if (box && chosen) box.scrollLeft = chosen.offsetLeft - (box.clientWidth - chosen.offsetWidth) / 2
  }, [value, day.date])

  const taken = (time: number) =>
    day.tables.filter(
      (table) => tableState(table, day, shortestStay(rules), now, time).kind === 'taken',
    ).length

  return (
    <RadioGroup
      ref={strip}
      aria-label={t`Moment`}
      orientation="horizontal"
      value={value}
      onChange={(next) =>
        void navigate({
          search: (search) => ({
            ...search,
            momento: next === present ? undefined : timeOf(Number(next)),
          }),
          state: (state) => state,
          replace: true,
          resetScroll: false,
        })
      }
      className="relative -mx-5 flex overflow-x-auto px-5 [scrollbar-width:none] sm:mx-0 sm:px-0"
    >
      {isToday && (
        <Moment value={present}>
          <Trans>Now</Trans>
        </Moment>
      )}
      {day.services.map(({ name, opens, closes }) => (
        <div key={name} className="flex flex-auto not-first:ml-4">
          {Array.from({ length: (closes - opens) / rules.slotMinutes }, (_, i) => {
            const time = opens + i * rules.slotMinutes
            return (
              <Moment key={time} value={String(time)} taken={taken(time)}>
                {timeOf(time)}
              </Moment>
            )
          })}
        </div>
      ))}
    </RadioGroup>
  )
}

/** On phones five and a half fit, so that a time cut in half shows that there are more. */
function Moment({ value, taken, children }: { value: string; taken?: number; children: React.ReactNode }) {
  const words = useWords()
  return (
    <Radio
      value={value}
      className={`flex min-h-12 min-w-[calc((100vw-2.25rem)/5.5)] cursor-pointer flex-col items-center justify-center rounded-lg leading-tight tabular-nums -outline-offset-2 transition-colors hover:bg-lime/8 data-focus-visible:outline-2 data-focus-visible:outline-ochre sm:min-w-13 data-selected:bg-lime data-selected:text-carob ${
        taken === undefined ? 'px-2' : 'flex-1'
      }`}
    >
      <span className="font-medium">{children}</span>
      {taken !== undefined && <span className="text-xs whitespace-nowrap opacity-75">{words.tables(taken)}</span>}
    </Radio>
  )
}
