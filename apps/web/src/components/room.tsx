import { Trans, useLingui } from '@lingui/react/macro'
import { motion, useReducedMotion, useScroll, useTransform } from 'motion/react'
import { useRef } from 'react'
import { useMotionPaused } from '../lib/motion'
import { Photo } from './photo'

/** The dining room. Its light comes up as the photo enters the screen. */
export function Room() {
  const { t } = useLingui()
  const still = useReducedMotion()
  const paused = useMotionPaused()
  const room = useRef<HTMLDivElement>(null)
  const { scrollYProgress } = useScroll({ target: room, offset: ['start end', 'end end'] })
  const dark = useTransform(scrollYProgress, [0.45, 1], [0.92, 0])

  return (
    <section id="room" tabIndex={-1} className="outline-none">
      <div ref={room} className="relative flex h-svh min-h-[34rem] items-end overflow-hidden">
        {/* This box has the shape of the photo and covers the screen, so the glow stays on the candle. */}
        <div className="absolute top-1/2 left-[42.3%] aspect-[3/2] h-full min-w-full -translate-x-[42.3%] -translate-y-1/2 upright:left-1/2">
          <Photo
            name="room"
            alt={t`Round wooden table with a lit candle in a dim dining room`}
            widths={[1400, 2400]}
            sizes="max(100vw, 150vh)"
            className="size-full"
          />
          <div
            aria-hidden="true"
            style={{ animationPlayState: paused ? 'paused' : undefined }}
            className="absolute inset-0 animate-flicker bg-[radial-gradient(circle_at_40.6%_54%,rgb(255_150_60/0.5),rgb(255_110_30/0.16)_7%,transparent_22%)] mix-blend-screen motion-reduce:animate-none motion-reduce:opacity-60"
          />
        </div>
        <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-2/3 bg-linear-to-t from-night to-transparent" />
        {!still && (
          <motion.div aria-hidden="true" style={{ opacity: dark }} className="absolute inset-0 bg-night" />
        )}
        <h2 className="wrap relative pb-10 text-title lg:pb-16">
          <span className="block max-w-[15ch]">
            <Trans>Fourteen tables, a candle on each.</Trans>
          </span>
        </h2>
      </div>
      <div className="wrap grid items-center gap-x-6 gap-y-8 pb-24 md:grid-cols-[1fr_1.35fr] lg:pb-32">
        <p className="max-w-[32ch] text-lead text-balance">
          <Trans>
            Each seats two to eight. Bread and olive oil come first, and the rest comes without a rush.
          </Trans>
        </p>
        <Photo
          name="bread"
          alt={t`Sliced bread beside a glass jug of olive oil`}
          widths={[700, 1400]}
          sizes="(min-width: 48rem) 55vw, 100vw"
          className="aspect-[15/11] w-full"
        />
      </div>
    </section>
  )
}
