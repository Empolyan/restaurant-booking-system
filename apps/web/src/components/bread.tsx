import { Trans, useLingui } from '@lingui/react/macro'
import { motion } from 'motion/react'
import { useMedia } from '../lib/motion'
import { Photo } from './photo'

/** What is on the table before anything else. It belongs to the dining room above it. */
export function Bread() {
  const { t } = useLingui()
  const still = useMedia('(prefers-reduced-motion: reduce)')
  return (
    <div className="wrap grid items-center gap-x-6 gap-y-8 pt-8 pb-24 md:grid-cols-[1fr_1.35fr] lg:pb-32">
      <p className="max-w-[32ch] text-lead text-balance">
        <Trans>
          Each seats two to eight. Bread and olive oil come first, and the rest comes without a rush.
        </Trans>
      </p>
      {/* Its light comes up once, like that of the photos before it. */}
      <motion.div
        initial={still ? false : { opacity: 0.08, scale: 1.04 }}
        whileInView={{ opacity: 1, scale: 1 }}
        viewport={{ once: true, amount: 0.45 }}
        transition={{ duration: 1.4, ease: [0.16, 1, 0.3, 1] }}
      >
        <Photo
          name="bread"
          alt={t`Sliced bread beside a glass jug of olive oil`}
          sizes="(min-width: 48rem) 55vw, 100vw"
          className="aspect-[15/11] w-full"
        />
      </motion.div>
    </div>
  )
}
