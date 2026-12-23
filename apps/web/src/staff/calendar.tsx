import { useQuery } from '@tanstack/react-query'
import type { CalendarDate } from '@internationalized/date'
import { getDayOfWeek } from '@internationalized/date'
import {
  Button,
  Calendar as AriaCalendar,
  CalendarCell,
  CalendarGrid,
  CalendarGridBody,
  CalendarGridHeader,
  CalendarHeaderCell,
  Heading,
  type CalendarProps,
} from 'react-aria-components'
import { rulesQuery } from '../lib/restaurant'
import { Icon } from './icon'
import { roundStyle } from './style'

/** One month, with the closed days dimmed. */
export function Calendar(props: Omit<CalendarProps<CalendarDate>, 'children'>) {
  const { data: rules } = useQuery(rulesQuery)
  // Monday is 0 here and 1 in the rules.
  const isClosed = (day: CalendarDate) =>
    rules?.closedWeekdays.includes(getDayOfWeek(day, 'pt-PT', 'mon') + 1)

  return (
    <AriaCalendar firstDayOfWeek="mon" {...props}>
      <div className="flex items-center justify-between pb-1">
        <Button slot="previous" className={roundStyle}>
          <Icon name="back" />
        </Button>
        <Heading className="font-sans text-base font-medium tracking-normal first-letter:uppercase" />
        <Button slot="next" className={roundStyle}>
          <Icon name="forward" />
        </Button>
      </div>
      <CalendarGrid>
        <CalendarGridHeader>
          {(weekday) => (
            <CalendarHeaderCell className="pb-1 text-sm font-normal text-lime-dim">
              {weekday}
            </CalendarHeaderCell>
          )}
        </CalendarGridHeader>
        <CalendarGridBody>
          {(day) => (
            <CalendarCell
              date={day}
              className={({ isSelected, isToday, isOutsideMonth, isDisabled }) =>
                `grid size-11 cursor-pointer place-items-center rounded-full tabular-nums outline-offset-0 transition-colors ${
                  isSelected
                    ? 'bg-lime text-carob'
                    : isDisabled
                      ? 'cursor-not-allowed text-carob-soft'
                      : `hover:bg-lime/12 ${isClosed(day) ? 'text-lime-dim/70' : ''}`
                } ${isToday ? 'font-bold underline decoration-ochre decoration-2 underline-offset-4' : ''} ${
                  isOutsideMonth ? 'invisible' : ''
                }`
              }
            />
          )}
        </CalendarGridBody>
      </CalendarGrid>
    </AriaCalendar>
  )
}
