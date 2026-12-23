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
import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { Film, ScenePicture } from '../film/film'
import { bread, clams, coals, figs, grill, pot, prawns, room } from '../film/scenes'
import { intlLocale } from '../i18n'
import { useMedia } from '../lib/motion'
import { buttonStyle } from './button'
import { MotionToggle } from './motion-toggle'
import { NextTable } from './next-table'
import { Rise } from './rise'
import { VisitWords } from './visit'

const scenes = [grill, clams, prawns, pot, figs, room, bread, coals]
/** How far to scroll from one scene to the next, in percent of the screen height. */
const step = 80
/** The share of a step after which the next scene comes, so that the page answers early. */
const threshold = 0.3

/** The words of every scene have to fit on one screen, and phones need more height for that. */
const noRoomForFilm =
  '(prefers-reduced-motion: reduce), (max-height: 35rem), (max-aspect-ratio: 1/1) and (max-height: 39rem)'

/** Links to a part of the page lead to these scenes. */
const anchors = [
  { id: 'menu', scene: 1 },
  { id: 'room', scene: 5 },
  { id: 'visit', scene: 7 },
]

/**
 * The whole home page, from the lit grill to the last coals. The screen stays while the
 * visitor scrolls, and one photo turns into the next. On low screens, or when the visitor
 * prefers less motion, the scenes are normal sections below each other.
 */
export function Story() {
  const { t } = useLingui()
  const stacked = useMedia(noRoomForFilm)
  const story = useRef<HTMLDivElement>(null)
  useKeptPlace(story)
  const alts = [
    t`Four whole mackerel grilling over glowing charcoal`,
    t`Bowl of open clams with fresh herbs`,
    t`Grilled prawns with garlic butter on a dark plate`,
    t`Two pots steaming on a dark stove`,
    t`Ripe figs on a linen cloth, one cut open`,
    t`Round wooden table with a lit candle in a dim dining room`,
    t`Sliced bread beside a glass jug of olive oil`,
    '',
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
    <BreadWords key="bread" />,
    <VisitWords key="visit" />,
  ]

  return (
    <div ref={story}>
      {stacked ? (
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
      )}
    </div>
  )
}

const stepHeight = () => (step * innerHeight) / 100

/**
 * Keeps the scene when a phone is turned. The page then gets other heights, and maybe
 * changes between the film and normal sections, so the same scroll offset is another scene.
 */
function useKeptPlace(story: RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    const layout = () =>
      ['(max-aspect-ratio: 1/1)', noRoomForFilm].map((query) => matchMedia(query).matches).join()
    let known = layout()
    let scene = 0
    // While the page is between two layouts, its scroll position means nothing.
    let turning = false

    // Normal sections are children of their own, and the film is a single one.
    const parts = () => [...(story.current?.children ?? [])]
    const remember = () => {
      if (turning || layout() !== known) return
      const tops = parts().map((part) => part.getBoundingClientRect().top)
      scene =
        tops.length > 1
          ? Math.max(0, tops.filter((top) => top < innerHeight / 2).length - 1)
          : Math.max(0, Math.min(scenes.length - 1, Math.round(-(tops[0] ?? 0) / stepHeight())))
    }
    const restore = () => {
      if (layout() === known) return
      known = layout()
      turning = true
      // After React has built the new layout.
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          const [first] = parts()
          const target = parts().length > 1 ? parts()[scene] : first
          const inFilm = parts().length > 1 ? 0 : scene * stepHeight()
          const top = target?.getBoundingClientRect().top ?? 0
          scrollBy({ top: top + inFilm, behavior: 'instant' })
          requestAnimationFrame(() => (turning = false))
        }),
      )
    }

    addEventListener('scroll', remember, { passive: true })
    addEventListener('resize', restore)
    return () => {
      removeEventListener('scroll', remember)
      removeEventListener('resize', restore)
    }
  }, [story])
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
    scrollBy({ top: top + scene * stepHeight(), behavior: 'instant' })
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
        <p className="mt-8 max-w-[32ch] animate-appear text-lead text-balance [animation-delay:800ms] motion-reduce:animate-none lg:mt-[min(3.5rem,6svh)]">
          <Trans>Fish over charcoal and slow clay pots, in the Algarve.</Trans>
        </p>
      </Rise>
      <Rise order={3}>
        <div className="mt-7 flex animate-appear flex-wrap items-center gap-x-7 gap-y-4 [animation-delay:800ms] motion-reduce:animate-none lg:mt-[min(2.5rem,4.5svh)]">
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

function BreadWords() {
  return (
    <div className="wrap relative flex items-start pt-24 pb-10 lg:pt-[17vh] upright:items-end">
      <div className="flex flex-col sm:w-[46%] upright:w-full">
        <Rise order={0} behind className="text-title">
          <h3>
            <Trans>First, bread and olive oil.</Trans>
          </h3>
        </Rise>
        <Rise order={1}>
          <p className="mt-6 max-w-[34ch] text-lead text-balance lg:mt-8">
            <Trans>The rest comes without a rush. Each table seats two to eight.</Trans>
          </p>
        </Rise>
      </div>
    </div>
  )
}
