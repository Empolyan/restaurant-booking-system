import { Trans, useLingui } from '@lingui/react/macro'
import { Link, createFileRoute } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { buttonStyle } from '../components/button'
import { TodayLine, WeekTable } from '../components/hours'
import { Roofline, Teeth } from '../components/roofline'
import { Photo, Window } from '../components/window'
import { intlLocale } from '../i18n'
import { contact } from '../lib/restaurant'

export const Route = createFileRoute('/')({ component: Home })

function Home() {
  const { t } = useLingui()
  return (
    <>
      <title>{t`Vagar · Algarve cooking, unhurried`}</title>
      <Hero />
      <Dishes />
      <House />
      <Visit />
    </>
  )
}

/** The page opens as a house front: sky, roofline, whitewashed wall and painted base. */
function Hero() {
  const { t } = useLingui()
  return (
    <section className="bg-indigo">
      <Roofline theme="light" animated />
      <div className="bg-lime">
        <div className="wrap grid items-center gap-10 pt-8 pb-14 lg:grid-cols-[1.1fr_1fr] lg:gap-16 lg:pb-20">
          <div className="flex flex-col items-start gap-6">
            <h1 className="text-hero">
              <Trans>Take your time.</Trans>
            </h1>
            <p className="max-w-[34ch] text-xl">
              <Trans>
                Clams, grilled sardines and bread that soaks up the sauce. Algarve cooking for lunch
                and dinner.
              </Trans>
            </p>
            <Link to="/reservar" className={`${buttonStyle()} text-lg`}>
              <Trans>Book a table</Trans>
            </Link>
            <TodayLine />
          </div>
          <Window>
            <Photo
              name="clay"
              alt={t`Seafood açorda in a clay dish, with a glass of white wine on a blue checked cloth`}
              sizes="(min-width: 64rem) 45vw, 92vw"
              className="aspect-[4/3]"
              priority
            />
          </Window>
        </div>
      </div>
      <div className="h-6 lg:h-10" />
    </section>
  )
}

function Dishes() {
  const { t } = useLingui()
  return (
    <section id="menu" className="wrap grid gap-x-16 gap-y-14 py-20 lg:grid-cols-[1.35fr_1fr] lg:py-28">
      <div className="flex flex-col gap-14">
        <div className="flex flex-col gap-4">
          <h2 className="text-title">
            <Trans>What we put on the table</Trans>
          </h2>
          <p className="max-w-prose">
            <Trans>Five dishes that rarely leave the menu. The rest depends on the market.</Trans>
          </p>
        </div>
        <Dish
          photo="clams"
          alt={t`Open clams in a tomato and coriander broth`}
          shape="aspect-[3/2]"
          name={t`Clams from the cataplana`}
          price={18}
        >
          <Trans>Tomato, chouriço, coriander and toast for the broth.</Trans>
        </Dish>
        <Dish
          photo="octopus"
          alt={t`Octopus tentacle over crushed potatoes with greens and olive oil`}
          shape="aspect-[16/10]"
          name={t`Octopus with crushed potatoes`}
          price={22}
        >
          <Trans>Slowly cooked, finished on the grill, with greens and olive oil.</Trans>
        </Dish>
      </div>
      <div className="flex flex-col gap-14 lg:pt-40">
        <Dish
          photo="sardines"
          alt={t`Grilled sardines with red pepper, boiled potatoes and salad`}
          shape="aspect-[4/5]"
          name={t`Grilled sardines`}
          price={14}
        >
          <Trans>Boiled potatoes, roasted pepper and salad.</Trans>
        </Dish>
        <Dish name={t`Seafood açorda in clay`} price={17}>
          <Trans>Bread, garlic, coriander and prawns. It arrives still bubbling.</Trans>
        </Dish>
        <Dish
          photo="natas"
          alt={t`Three custard tarts on a blue-rimmed plate`}
          shape="aspect-[3/2]"
          name={t`Three custard tarts`}
          price={5}
        >
          <Trans>Warm, with cinnamon if you ask.</Trans>
        </Dish>
      </div>
    </section>
  )
}

interface DishProps {
  name: string
  price: number
  children: ReactNode
  photo?: string
  alt?: string
  shape?: string
}

function Dish({ name, price, children, photo, alt = '', shape }: DishProps) {
  const { i18n } = useLingui()
  const euros = new Intl.NumberFormat(intlLocale(i18n.locale), {
    style: 'currency',
    currency: 'EUR',
    maximumFractionDigits: 0,
  })
  return (
    <article className="flex flex-col gap-5">
      {photo && <Photo name={photo} alt={alt} sizes="(min-width: 64rem) 50vw, 92vw" className={shape} />}
      <div className="border-t-4 border-indigo pt-3">
        <div className="flex items-baseline justify-between gap-6">
          <h3 className="text-dish">{name}</h3>
          <p className="text-xl font-semibold tabular-nums">{euros.format(price)}</p>
        </div>
        <p className="mt-1 text-carob-soft">{children}</p>
      </div>
    </article>
  )
}

function House() {
  const { t } = useLingui()
  return (
    <section id="house" className="bg-ochre">
      <Teeth className="text-lime" />
      <div className="wrap grid gap-10 py-20 lg:grid-cols-[1fr_1.6fr] lg:items-end lg:gap-16 lg:py-28">
        <div className="flex flex-col gap-5">
          <h2 className="text-title">
            <Trans>White walls, wooden tables</Trans>
          </h2>
          <p className="max-w-[45ch] text-lg">
            <Trans>
              There are fourteen tables, for two to eight people. Daylight reaches all of them at
              lunch, and nobody brings the bill until you ask.
            </Trans>
          </p>
        </div>
        <Photo
          name="interior"
          alt={t`Dining room with white walls, patterned tiles, wooden tables and wicker lamps`}
          sizes="(min-width: 64rem) 60vw, 92vw"
          className="aspect-[3/2] lg:aspect-[16/10]"
        />
      </div>
    </section>
  )
}

function Visit() {
  const { t } = useLingui()
  return (
    <section
      id="visit"
      className="wrap grid gap-x-16 gap-y-12 py-20 lg:grid-cols-[1fr_1.35fr] lg:items-center lg:py-28"
    >
      <Window>
        <Photo
          name="house"
          alt={t`Whitewashed corner house with blue window surrounds under a deep blue sky`}
          sizes="(min-width: 64rem) 38vw, 92vw"
          className="aspect-square lg:aspect-[4/5]"
        />
      </Window>
      <div className="flex flex-col gap-8">
        <h2 className="text-title">
          <Trans>Come for lunch, stay for coffee</Trans>
        </h2>
        <WeekTable />
        <address className="flex flex-wrap gap-x-12 gap-y-4 not-italic">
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
        <Link to="/reservar" className={`${buttonStyle()} self-start text-lg`}>
          <Trans>Book a table</Trans>
        </Link>
      </div>
    </section>
  )
}
