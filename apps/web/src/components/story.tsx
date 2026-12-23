import { Trans, useLingui } from '@lingui/react/macro'
import { Link } from '@tanstack/react-router'
import {
  motion,
  useMotionValueEvent,
  useScroll,
  useSpring,
  useTransform,
  type MotionValue,
} from 'motion/react'
import { useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Film, ScenePicture } from '../film/film'
import { clams, figs, grill, pot, prawns, room } from '../film/scenes'
import { intlLocale } from '../i18n'
import { useMedia } from '../lib/motion'
import { buttonStyle } from './button'
import { MotionToggle } from './motion-toggle'
import { NextTable } from './next-table'

const scenes = [grill, clams, prawns, pot, figs, room]
/** How far to scroll from one scene to the next, in percent of the screen height. */
const step = 80
/** The share of a step after which the next scene comes, so that the page answers early. */
const threshold = 0.3

/** Links to a part of the page lead to these scenes. */
const anchors = [
  { id: 'menu', scene: 1 },
  { id: 'room', scene: 5 },
]

/**
 * From the grill to the dining room. The screen stays while the visitor scrolls, and one
 * photo turns into the next. On low screens, or when the visitor prefers less motion, the
 * scenes are normal sections below each other.
 */
export function Story() {
  const { t } = useLingui()
  const stacked = useMedia('(prefers-reduced-motion: reduce), (max-height: 30rem)')
  const alts = [
    t`Four whole mackerel grilling over glowing charcoal`,
    t`Bowl of open clams with fresh herbs`,
    t`Grilled prawns with garlic butter on a dark plate`,
    t`Two pots steaming on a dark stove`,
    t`Ripe figs on a linen cloth, one cut open`,
    t`Round wooden table with a lit candle in a dim dining room`,
  ]
  const words = [
    <OpeningWords key="opening" />,
    <DishWords
      key="clams"
      first
      name={t`Clams with garlic and herbs`}
      text={t`Olive oil, white wine and lemon. The bread is for the sauce.`}
      price={18}
      place="items-end justify-end sm:[&>div]:w-[38%]"
    />,
    <DishWords
      key="prawns"
      name={t`Prawns off the grill`}
      text={t`Garlic butter, lemon, and a plate that is still hot.`}
      price={21}
      place="items-end justify-start sm:[&>div]:w-[36%]"
    />,
    <DishWords
      key="pot"
      name={t`The pot of the day`}
      text={t`Rice or bread stew, depending on the market. It simmers all morning.`}
      price={16}
      place="items-center justify-end sm:[&>div]:w-[38%]"
    />,
    <DishWords
      key="figs"
      name={t`Figs, almonds and honey`}
      text={t`From late summer until the tree says otherwise.`}
      price={7}
      place="items-start justify-start lg:pt-[15vh] sm:[&>div]:w-[60%]"
    />,
    <RoomWords key="room" />,
  ]

  return stacked ? (
    scenes.map((scene, index) => (
      <section
        key={scene.photo}
        id={anchors.find((anchor) => anchor.scene === index)?.id}
        tabIndex={-1}
        data-state="now"
        className={`group/scene relative isolate flex overflow-hidden outline-none ${
          index === 0 ? 'min-h-[max(100svh,34rem)]' : 'min-h-svh'
        }`}
      >
        <ScenePicture scene={scene} alt={alts[index] ?? ''} eager={index === 0} />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-linear-to-t from-night to-night/20 lg:hidden upright:from-30% upright:to-transparent"
        />
        {words[index]}
      </section>
    ))
  ) : (
    <PinnedStory alts={alts} words={words} />
  )
}

function PinnedStory({ alts, words }: { alts: string[]; words: ReactNode[] }) {
  const section = useRef<HTMLElement>(null)
  const parts = useRef<(HTMLDivElement | null)[]>([])
  const [active, setActive] = useState(0)
  const { scrollYProgress } = useScroll({ target: section, offset: ['start start', 'end end'] })
  // Counted in scenes: 0 is the first, 1 the second, and halfway between them 0.5.
  const position = useTransform(() => scrollYProgress.get() * (scenes.length - 1))

  useMotionValueEvent(position, 'change', (now) => {
    const down = now > (position.getPrevious() ?? 0)
    setActive((scene) =>
      down
        ? Math.max(scene, Math.floor(now + 1 - threshold))
        : Math.min(scene, Math.max(0, Math.ceil(now - 1 + threshold))),
    )
  })

  const goTo = (scene: number) => {
    const top = section.current?.getBoundingClientRect().top ?? 0
    scrollBy({ top: top + (scene * step * innerHeight) / 100, behavior: 'instant' })
  }

  return (
    <section
      ref={section}
      className="relative"
      style={{ height: `${(scenes.length - 1) * step + 100}svh` }}
    >
      {anchors.map(({ id, scene }) => (
        <div
          key={id}
          id={id}
          tabIndex={-1}
          // The keyboard goes on from the words of the scene.
          onFocus={() => parts.current[scene]?.focus({ preventScroll: true })}
          className="absolute outline-none"
          style={{ top: `${scene * step}svh` }}
        />
      ))}
      <div className="sticky top-0 h-svh overflow-hidden">
        <Film scenes={scenes} alts={alts} active={active} position={position} eager />
        {words.map((content, index) => (
          <SceneWords
            key={scenes[index]?.photo}
            ref={(element) => {
              parts.current[index] = element
            }}
            index={index}
            active={active}
            position={position}
            onFocus={() => goTo(index)}
          >
            {content}
          </SceneWords>
        ))}
      </div>
    </section>
  )
}

interface SceneWordsProps {
  index: number
  active: number
  position: MotionValue<number>
  /** The keyboard reached a scene that is not on the screen. */
  onFocus: () => void
  children: ReactNode
  ref: (element: HTMLDivElement | null) => void
}

function SceneWords({ index, active, position, onFocus, children, ref }: SceneWordsProps) {
  // The words follow every bit of scrolling, so the page never feels stuck.
  const shift = useTransform(position, (now) => Math.max(-1, Math.min(1, index - now)) * 44)
  const y = useSpring(shift, { stiffness: 140, damping: 26, mass: 0.6 })
  const state = index === active ? 'now' : index < active ? 'past' : 'next'

  return (
    <motion.div
      ref={ref}
      tabIndex={-1}
      data-state={state}
      style={{ y }}
      onFocus={state === 'now' ? undefined : onFocus}
      className={`group/scene absolute inset-0 flex outline-none ${
        state === 'now' ? '' : 'pointer-events-none'
      }`}
    >
      {children}
    </motion.div>
  )
}

interface RiseProps {
  order: number
  behind?: boolean
  className?: string
  children: ReactNode
}

/**
 * Words that leave quickly and come calmly, one after the other. `order` says when.
 * With `behind` they rise from behind an edge instead of only fading in.
 */
function Rise({ order, behind, className = '', children }: RiseProps) {
  return (
    // The edge leaves room for accents and for letters such as g and j. Parents are flex
    // columns, where the negative margins do not collapse.
    <div className={behind ? `-my-[0.3em] overflow-clip py-[0.3em] ${className}` : className}>
      <div
        style={{ '--delay': `${620 + order * 110 - order ** 2 * 10}ms` } as CSSProperties}
        className={`transition-[translate,opacity] duration-300 ease-out group-data-[state=now]/scene:delay-(--delay) group-data-[state=now]/scene:duration-1100 group-data-[state=now]/scene:ease-calm group-data-[state=next]/scene:opacity-0 group-data-[state=past]/scene:opacity-0 ${
          behind
            ? 'group-data-[state=next]/scene:translate-y-[70%] group-data-[state=past]/scene:-translate-y-[35%]'
            : 'group-data-[state=next]/scene:translate-y-6 group-data-[state=past]/scene:-translate-y-4'
        }`}
      >
        {children}
      </div>
    </div>
  )
}

function OpeningWords() {
  return (
    <div className="wrap relative isolate flex flex-col items-start justify-end pt-24 pb-8 lg:pb-16">
      {/* On short phones the words reach the fish, so the light fades out behind them. */}
      <div className="absolute inset-x-0 bottom-0 -z-10 hidden h-[30rem] bg-linear-to-t from-night from-60% to-transparent opacity-0 transition-opacity duration-500 group-data-[state=now]/scene:opacity-100 upright:block" />
      <h1 className="flex flex-col text-hero">
        {/* Each language breaks after its second word. */}
        <Rise order={0} behind>
          <span className="block animate-surface [animation-delay:150ms] motion-reduce:animate-none">
            <Trans comment="First line of the headline: Take your / time.">Take your</Trans>
          </span>
        </Rise>{' '}
        <Rise order={1} behind>
          <span className="block animate-surface [animation-delay:420ms] motion-reduce:animate-none">
            <Trans comment="Second line of the headline: Take your / time.">time.</Trans>
          </span>
        </Rise>
      </h1>
      <Rise order={2}>
        <p className="mt-8 max-w-[32ch] animate-appear text-lead text-balance [animation-delay:800ms] motion-reduce:animate-none lg:mt-14">
          <Trans>Fish over charcoal and slow clay pots, in the Algarve.</Trans>
        </p>
      </Rise>
      <Rise order={3}>
        <div className="mt-7 flex animate-appear flex-wrap items-center gap-x-7 gap-y-4 [animation-delay:800ms] motion-reduce:animate-none lg:mt-10">
          <Link to="/reservar" className={buttonStyle()}>
            <Trans>Book a table</Trans>
          </Link>
          <NextTable />
        </div>
      </Rise>
      <MotionToggle className="absolute right-[clamp(0.5rem,3.6vw,4rem)] bottom-6 group-data-[state=next]/scene:opacity-0 group-data-[state=past]/scene:opacity-0 lg:bottom-14" />
    </div>
  )
}

interface DishWordsProps {
  name: string
  text: string
  price: number
  /** Where the photo is dark enough for words on a wide screen. */
  place: string
  first?: boolean
}

function DishWords({ name, text, price, place, first }: DishWordsProps) {
  const { i18n, t } = useLingui()
  const euros = new Intl.NumberFormat(intlLocale(i18n.locale), {
    style: 'currency',
    currency: 'EUR',
    maximumFractionDigits: 0,
  })
  return (
    <article
      className={`wrap relative flex pt-24 pb-10 lg:py-16 ${place} upright:items-end upright:justify-start upright:[&>div]:w-full`}
    >
      <div className="flex flex-col">
        {first && <h2 className="sr-only">{t`From the menu`}</h2>}
        <Rise order={0} behind className="text-title">
          <h3>{name}</h3>
        </Rise>
        <Rise order={1}>
          <p className="mt-6 max-w-[34ch] text-lead text-balance lg:mt-8">{text}</p>
        </Rise>
        <Rise order={2}>
          <p className="mt-4 text-lead text-lime-dim tabular-nums">{euros.format(price)}</p>
        </Rise>
      </div>
    </article>
  )
}

function RoomWords() {
  return (
    <div className="wrap relative flex items-end pt-24 pb-10 lg:pb-16">
      <Rise order={0} behind className="text-title">
        <h2 className="max-w-[15ch]">
          <Trans>Fourteen tables, a candle on each.</Trans>
        </h2>
      </Rise>
    </div>
  )
}
