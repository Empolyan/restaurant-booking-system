import { Trans, useLingui } from '@lingui/react/macro'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { Button } from 'react-aria-components'
import { intlLocale } from '../i18n'
import { contact, rulesQuery, weekdayNames, type Rules } from '../lib/restaurant'
import { buttonStyle } from './button'
import { NextTable } from './next-table'
import { Rise } from './rise'

/** Hours, address and the last invitation, beside coals that are burning down. */
export function VisitWords() {
  const { data: rules, errorUpdateCount, isFetching, refetch } = useQuery(rulesQuery)
  return (
    <div className="wrap relative isolate flex items-center justify-end pt-20 pb-6 upright:items-start upright:justify-start upright:pt-[max(5rem,11svh)]">
      {/* On screens that are not very wide the coals reach under the words. */}
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-10 bg-linear-to-l from-night from-46% to-transparent to-72% opacity-0 transition-opacity duration-500 group-data-[state=now]/scene:opacity-100 max-sm:from-90% very-wide:hidden upright:hidden"
      />
      <div className="flex w-full flex-col sm:w-[50%] upright:w-full">
        {rules ? (
          <Hours rules={rules} />
        ) : (
          <div role="status" className="flex min-h-72 flex-col items-start justify-end gap-6">
            {errorUpdateCount > 0 ? (
              <>
                <p className="text-lead">
                  <Trans>We could not load the opening hours.</Trans>
                </p>
                <Button
                  className={buttonStyle('quiet')}
                  isPending={isFetching}
                  onPress={() => refetch()}
                >
                  <Trans>Try again</Trans>
                </Button>
              </>
            ) : (
              <p className="text-lead text-lime-dim">
                <Trans>Loading the opening hours…</Trans>
              </p>
            )}
          </div>
        )}
        <Rise order={3}>
          <address className="mt-6 flex flex-wrap gap-x-12 gap-y-3 not-italic lg:mt-[min(2.5rem,4.5svh)]">
            <p>
              {contact.street}
              <br />
              Algarve, Portugal
            </p>
            <p>
              {contact.phone}
              <br />
              {contact.email}
            </p>
          </address>
        </Rise>
        <Rise order={4}>
          <div className="mt-7 flex flex-wrap items-center gap-x-7 gap-y-3 lg:mt-[min(2.5rem,4.5svh)]">
            <Link to="/reservar" className={buttonStyle()}>
              <Trans>Book a table</Trans>
            </Link>
            <NextTable />
          </div>
        </Rise>
      </div>
    </div>
  )
}

function Hours({ rules }: { rules: Rules }) {
  const { i18n } = useLingui()
  const { range, open, closed } = weekdayNames(rules.closedWeekdays, intlLocale(i18n.locale))
  return (
    <>
      <Rise order={0} behind className="text-title">
        <h2>
          {range ? (
            <Trans>
              Open {range.first} to {range.last}.
            </Trans>
          ) : (
            <Trans>Open on {open}.</Trans>
          )}
        </h2>
      </Rise>
      <Rise order={1}>
        <dl className="mt-6 grid grid-cols-[auto_1fr] items-baseline gap-x-5 gap-y-2 sm:gap-x-8 lg:mt-[min(2.5rem,4.5svh)]">
          {rules.services.map(({ name, opens, closes }) => (
            <div key={name} className="contents">
              <dt className="text-xl">{name === 'lunch' ? <Trans>Lunch</Trans> : <Trans>Dinner</Trans>}</dt>
              <dd className="font-display text-hours font-[260] whitespace-nowrap lining-nums tabular-nums">
                {opens}–{closes}
              </dd>
            </div>
          ))}
        </dl>
      </Rise>
      {closed && (
        <Rise order={2}>
          <p className="mt-4 text-lime-dim">
            <Trans>Day off: {closed}.</Trans>
          </p>
        </Rise>
      )}
    </>
  )
}
