import { Trans, useLingui } from '@lingui/react/macro'
import { Link, createFileRoute } from '@tanstack/react-router'
import { buttonStyle } from '../components/button'
import { Dishes } from '../components/dishes'
import { EmberPhoto } from '../components/ember-photo'
import { MotionToggle } from '../components/motion-toggle'
import { NextTable } from '../components/next-table'
import { Room } from '../components/room'
import { Visit } from '../components/visit'

export const Route = createFileRoute('/')({ component: Home })

function Home() {
  const { t } = useLingui()
  return (
    <>
      <title>{t`Vagar · Fish over charcoal, in the Algarve`}</title>
      <Opening />
      <Dishes />
      <Room />
      <Visit />
    </>
  )
}

function Opening() {
  const { t } = useLingui()
  return (
    <section className="relative isolate flex min-h-[max(100svh,34rem)] flex-col justify-end">
      <EmberPhoto
        scene="grill"
        eager
        alt={t`Four whole mackerel grilling over glowing charcoal`}
      />
      <div className="wrap relative isolate flex flex-col items-start pb-8 lg:pb-16">
        {/* On short phones the words reach the fish, so the light fades out behind them. */}
        <div className="absolute inset-x-0 -top-24 bottom-0 -z-10 hidden bg-linear-to-t from-night from-60% to-transparent upright:block" />
        <h1 className="text-hero">
          {/* Each language breaks after its second word. */}
          <span className="block animate-surface [animation-delay:150ms] motion-reduce:animate-none">
            <Trans comment="First line of the headline: Take your / time.">Take your</Trans>
          </span>{' '}
          <span className="block animate-surface [animation-delay:420ms] motion-reduce:animate-none">
            <Trans comment="Second line of the headline: Take your / time.">time.</Trans>
          </span>
        </h1>
        <p className="mt-8 max-w-[32ch] text-balance animate-appear text-lead text-lime [animation-delay:800ms] motion-reduce:animate-none lg:mt-14">
          <Trans>Fish over charcoal and slow clay pots, in the Algarve.</Trans>
        </p>
        <div className="mt-7 flex max-w-[48%] animate-appear flex-wrap items-center gap-x-7 gap-y-4 upright:max-w-none [animation-delay:800ms] motion-reduce:animate-none lg:mt-10">
          <Link to="/reservar" className={buttonStyle()}>
            <Trans>Book a table</Trans>
          </Link>
          <NextTable />
        </div>
        <MotionToggle className="absolute right-[clamp(0.5rem,3.6vw,4rem)] bottom-6 lg:bottom-14" />
      </div>
    </section>
  )
}
