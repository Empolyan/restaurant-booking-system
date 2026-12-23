import { Trans, useLingui } from '@lingui/react/macro'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { Button } from 'react-aria-components'
import { Film } from '../film/film'
import { coals } from '../film/scenes'
import { intlLocale } from '../i18n'
import { contact, rulesQuery, weekdayNames, type Rules } from '../lib/restaurant'
import { buttonStyle } from './button'
import { NextTable } from './next-table'

const closing = [coals]
const decorative = ['']

/** Hours, address and the last invitation, beside coals that are burning down. */
export function Visit() {
  const { data: rules, errorUpdateCount, isFetching, refetch } = useQuery(rulesQuery)
  return (
    <section
      id="visit"
      tabIndex={-1}
      className="relative isolate outline-none flex min-h-[max(100svh,44rem)] items-center upright:min-h-[max(150svh,72rem)] upright:items-start"
    >
      <Film scenes={closing} alts={decorative} active={0} />
      {/* On a phone held sideways the coals reach under the words. */}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-linear-to-l from-night from-50% to-transparent max-sm:from-90% lg:hidden upright:hidden"
      />
      <div className="wrap relative py-24">
        <div className="ml-auto sm:w-[50%] upright:ml-0 upright:w-full">
          {rules ? (
            <Hours rules={rules} />
          ) : (
            <div role="status" className="flex min-h-80 flex-col items-start justify-end gap-6">
              {errorUpdateCount > 0 ? (
                <>
                  <p className="text-xl">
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
                <p className="text-xl text-lime-dim">
                  <Trans>Loading the opening hours…</Trans>
                </p>
              )}
            </div>
          )}
          <address className="mt-12 flex flex-wrap gap-x-14 gap-y-4 not-italic">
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
          <div className="mt-10 flex flex-wrap items-center gap-x-7 gap-y-4">
            <Link to="/reservar" className={buttonStyle()}>
              <Trans>Book a table</Trans>
            </Link>
            <NextTable />
          </div>
        </div>
      </div>
    </section>
  )
}

function Hours({ rules }: { rules: Rules }) {
  const { i18n } = useLingui()
  const { range, open, closed } = weekdayNames(rules.closedWeekdays, intlLocale(i18n.locale))
  return (
    <>
      <h2 className="text-title">
        {range ? (
          <Trans>
            Open {range.first} to {range.last}.
          </Trans>
        ) : (
          <Trans>Open on {open}.</Trans>
        )}
      </h2>
      <dl className="mt-10 grid grid-cols-[auto_1fr] items-baseline gap-x-8 gap-y-3 lg:mt-14">
        {rules.services.map(({ name, opens, closes }) => (
          <div key={name} className="contents">
            <dt className="text-xl">{name === 'lunch' ? <Trans>Lunch</Trans> : <Trans>Dinner</Trans>}</dt>
            <dd className="font-display text-hours font-[260] whitespace-nowrap lining-nums tabular-nums">
              {opens}–{closes}
            </dd>
          </div>
        ))}
      </dl>
      {closed && (
        <p className="mt-6 text-lime-dim">
          <Trans>Day off: {closed}.</Trans>
        </p>
      )}
    </>
  )
}
