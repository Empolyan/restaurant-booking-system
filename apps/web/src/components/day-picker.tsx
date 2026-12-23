import { parseDate, type CalendarDate } from '@internationalized/date'
import { Trans, useLingui } from '@lingui/react/macro'
import { useState } from 'react'
import {
  Button,
  Calendar,
  CalendarCell,
  CalendarGrid,
  CalendarGridBody,
  CalendarGridHeader,
  CalendarHeaderCell,
  CalendarHeading,
} from 'react-aria-components'
import { intlLocale } from '../i18n'
import { dayOfMonth, weekdayOf } from '../lib/dates'
import { weekdayNames, type Rules } from '../lib/restaurant'

interface Props {
  rules: Rules
  day: string | undefined
  onChange: (day: string) => void
  labelledBy: string
}

/** The days that can be booked. Closed days and days outside the window cannot be chosen. */
export function DayPicker({ rules, day, onChange, labelledBy }: Props) {
  const { i18n } = useLingui()
  const locale = intlLocale(i18n.locale)
  const { firstDate, lastDate } = rules.bookingWindow
  const [first, last] = [parseDate(firstDate), parseDate(lastDate)]
  const value = day ? parseDate(day) : null

  // A day can also be chosen elsewhere, and its month then has to come into view.
  const [focused, setFocused] = useState<CalendarDate>(value ?? first)
  const [shownDay, setShownDay] = useState(day)
  if (day !== shownDay) {
    setShownDay(day)
    if (value) setFocused(value)
  }

  const { closed } = weekdayNames(rules.closedWeekdays, locale)
  const until = dayOfMonth(lastDate, locale)

  return (
    <div className="max-w-md">
      <Calendar
        aria-labelledby={labelledBy}
        value={value}
        onChange={(date) => onChange(date.toString())}
        focusedValue={focused}
        onFocusChange={setFocused}
        minValue={first}
        maxValue={last}
        isDateUnavailable={(date) => rules.closedWeekdays.includes(weekdayOf(date.toString()))}
        firstDayOfWeek="mon"
      >
        <header className="flex items-center">
          <CalendarHeading className="mr-auto text-xl font-[380] tracking-[-0.01em] lining-nums first-letter:uppercase" />
          <MonthButton slot="previous" path="M14.5 5l-7 7 7 7" />
          <MonthButton slot="next" path="M9.5 5l7 7-7 7" />
        </header>
        <CalendarGrid className="mt-2 w-full table-fixed border-collapse" weekdayStyle="short">
          <CalendarGridHeader>
            {(name) => (
              <CalendarHeaderCell className="pb-2 text-[0.8125rem] font-normal text-lime-dim">
                {name.replace('.', '').slice(0, 3)}
              </CalendarHeaderCell>
            )}
          </CalendarGridHeader>
          <CalendarGridBody>
            {(date) => (
              <CalendarCell
                date={date}
                className="mx-auto my-0.5 grid aspect-square w-full max-w-11 cursor-pointer place-items-center rounded-full border border-transparent tabular-nums outline-offset-2 transition-[background-color,border-color,color] duration-200 data-disabled:cursor-default data-disabled:text-carob-soft data-focus-visible:outline-2 data-focus-visible:outline-ochre data-hovered:border-lime/45 data-outside-month:invisible data-selected:bg-lime data-selected:text-carob data-unavailable:cursor-default data-unavailable:border-transparent data-unavailable:not-data-disabled:text-lime/50 data-unavailable:not-data-disabled:line-through"
              />
            )}
          </CalendarGridBody>
        </CalendarGrid>
      </Calendar>
      <p className="mt-4 text-[0.9375rem] text-lime-dim">
        {closed && (
          <>
            <Trans>Day off: {closed}.</Trans>{' '}
          </>
        )}
        <Trans>Bookings until {until}.</Trans>
      </p>
    </div>
  )
}

function MonthButton({ slot, path }: { slot: 'previous' | 'next'; path: string }) {
  return (
    <Button
      slot={slot}
      className="grid size-11 cursor-pointer place-items-center rounded-full transition-colors duration-200 data-disabled:cursor-default data-disabled:text-carob-soft data-hovered:bg-lime/10"
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        className="size-5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d={path} />
      </svg>
    </Button>
  )
}
