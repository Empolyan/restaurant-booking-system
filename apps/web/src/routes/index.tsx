import { Trans, useLingui } from '@lingui/react/macro'
import { useQuery } from '@tanstack/react-query'
import { Link, createFileRoute } from '@tanstack/react-router'
import { buttonStyle } from '../components/button'
import { EmberPhoto } from '../components/ember-photo'
import { intlLocale } from '../i18n'
import { dayName, nextTableQuery } from '../lib/restaurant'

export const Route = createFileRoute('/')({ component: Home })

function Home() {
  const { t } = useLingui()
  return (
    <section className="relative isolate flex min-h-[max(100svh,34rem)] flex-col justify-end">
      <title>{t`Vagar · Fish over charcoal, in the Algarve`}</title>
      <EmberPhoto alt={t`Four whole mackerel grilling over glowing charcoal`} />
      <div className="wrap relative isolate flex flex-col items-start pb-8 lg:pb-16">
        {/* On short phones the words reach the fish, so the light fades out behind them. */}
        <div className="absolute inset-x-0 -top-24 bottom-0 -z-10 hidden bg-linear-to-t from-night from-60% to-transparent upright:block" />
        <h1 className="text-hero upright:text-hero-upright">
          {/* Each language breaks after its second word. */}
          <span className="block animate-surface [animation-delay:150ms] motion-reduce:animate-none">
            <Trans comment="First line of the headline: Take your / time.">Take your</Trans>
          </span>{' '}
          <span className="block animate-surface [animation-delay:420ms] motion-reduce:animate-none">
            <Trans comment="Second line of the headline: Take your / time.">time.</Trans>
          </span>
        </h1>
        <p className="mt-8 max-w-[32ch] text-balance animate-appear text-xl leading-snug text-lime [animation-delay:800ms] motion-reduce:animate-none lg:mt-14 lg:text-[1.375rem]">
          <Trans>Fish over charcoal and slow clay pots, in the Algarve.</Trans>
        </p>
        <div className="mt-7 flex max-w-[48%] animate-appear flex-wrap items-center gap-x-7 gap-y-4 upright:max-w-none [animation-delay:800ms] motion-reduce:animate-none lg:mt-10">
          <Link to="/reservar" className={buttonStyle()}>
            <Trans>Book a table</Trans>
          </Link>
          <NextTable />
        </div>
      </div>
    </section>
  )
}

/** A real answer from the booking system. While there is none, the line stays empty. */
function NextTable() {
  const { i18n } = useLingui()
  const { data: next } = useQuery(nextTableQuery(2))
  if (!next) return <p className="min-h-7" />

  const day = dayName(next.date, next.daysAhead, intlLocale(i18n.locale))
  return (
    <p className="min-h-7 animate-appear text-lime-dim tabular-nums motion-reduce:animate-none">
      <Trans>
        Next table for two: {day}, {next.time}
      </Trans>
    </p>
  )
}
