import { Trans, useLingui } from '@lingui/react/macro'
import { useQuery } from '@tanstack/react-query'
import { intlLocale } from '../i18n'
import { dayName, nextTableQuery, rulesQuery } from '../lib/restaurant'

/** A real answer from the booking system. While there is none, the line stays empty. */
export function NextTable() {
  const { i18n } = useLingui()
  const { data: rules } = useQuery(rulesQuery)
  const { data: next } = useQuery(nextTableQuery(2, rules))
  if (!next) return <p className="min-h-7" />

  const day = dayName(next.date, intlLocale(i18n.locale))
  return (
    <p className="min-h-7 animate-appear text-lime-dim tabular-nums motion-reduce:animate-none">
      <Trans>
        Next table for two: {day}, {next.time}
      </Trans>
    </p>
  )
}
