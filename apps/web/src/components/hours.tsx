import { Trans, useLingui } from '@lingui/react/macro'
import { useQuery } from '@tanstack/react-query'
import { Button } from 'react-aria-components'
import { intlLocale } from '../i18n'
import { rulesQuery, weekdayIn, weekdayName } from '../lib/restaurant'
import { buttonStyle } from './button'

const weekdays = [1, 2, 3, 4, 5, 6, 7]

/** One line for the hero. It stays empty until the hours are known. */
export function TodayLine() {
  const { data: rules } = useQuery(rulesQuery)
  if (!rules) return <p className="min-h-7" />

  const closed = rules.closedWeekdays.includes(weekdayIn(rules.timezone))
  const hours = rules.services.map(({ opens, closes }) => `${opens}–${closes}`).join(' · ')
  return (
    <p className="min-h-7 font-semibold">
      {closed ? <Trans>Closed today</Trans> : <Trans>Open today {hours}</Trans>}
    </p>
  )
}

export function WeekTable() {
  const { i18n } = useLingui()
  const { data: rules, isError, isFetching, refetch } = useQuery(rulesQuery)

  if (!rules) {
    return (
      <div className="flex min-h-80 flex-col items-start gap-4" role="status">
        {isError && !isFetching ? (
          <>
            <p>
              <Trans>We could not load the opening hours.</Trans>
            </p>
            <Button className={buttonStyle('outline')} onPress={() => refetch()}>
              <Trans>Try again</Trans>
            </Button>
          </>
        ) : (
          <p>
            <Trans>Loading the opening hours…</Trans>
          </p>
        )}
      </div>
    )
  }

  const today = weekdayIn(rules.timezone)
  return (
    <table className="w-full whitespace-nowrap tabular-nums">
      <caption className="sr-only">
        <Trans>Opening hours</Trans>
      </caption>
      <tbody>
        {weekdays.map((weekday) => {
          const closed = rules.closedWeekdays.includes(weekday)
          return (
            <tr
              key={weekday}
              aria-current={weekday === today ? 'date' : undefined}
              className="border-b border-carob/20 aria-[current=date]:bg-ochre-soft aria-[current=date]:font-semibold"
            >
              <th scope="row" className="py-2.5 pl-2 text-left sm:pl-3 font-[inherit] first-letter:uppercase">
                {weekdayName(weekday, intlLocale(i18n.locale))}
              </th>
              {closed ? (
                <td colSpan={rules.services.length} className="py-2.5 pr-2 text-right sm:pr-3">
                  <Trans>Closed</Trans>
                </td>
              ) : (
                rules.services.map(({ name, opens, closes }) => (
                  <td key={name} className="py-2.5 pr-2 text-right sm:pr-3">
                    {opens}–{closes}
                  </td>
                ))
              )}
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}
