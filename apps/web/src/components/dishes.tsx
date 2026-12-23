import { useLingui } from '@lingui/react/macro'
import { motion, useReducedMotion, useScroll, useTransform, type MotionStyle, type MotionValue } from 'motion/react'
import { useRef } from 'react'
import { intlLocale } from '../i18n'
import { FullPhoto } from './photo'

interface Dish {
  photo: string
  alt: string
  name: string
  text: string
  price: number
  /** Where the photo is dark enough for words on a wide screen. */
  words: string
  /** Which part of the photo stays when a wide screen cuts it. */
  crop: string
}

function useDishes(): Dish[] {
  const { t } = useLingui()
  return [
    {
      photo: 'clams',
      alt: t`Bowl of open clams with fresh herbs`,
      name: t`Clams with garlic and herbs`,
      text: t`Olive oil, white wine and lemon. The bread is for the sauce.`,
      price: 18,
      words: 'items-end justify-end [&>div]:w-[38%]',
      crop: 'object-left',
    },
    {
      photo: 'prawns',
      alt: t`Grilled prawns with garlic butter on a dark plate`,
      name: t`Prawns off the grill`,
      text: t`Garlic butter, lemon, and a plate that is still hot.`,
      price: 21,
      words: 'items-end justify-start [&>div]:w-[36%]',
      crop: 'object-right',
    },
    {
      photo: 'pot',
      alt: t`Two pots steaming on a dark stove`,
      name: t`The pot of the day`,
      text: t`Rice or bread stew, depending on the market. It simmers all morning.`,
      price: 16,
      words: 'items-center justify-end [&>div]:w-[38%]',
      crop: 'object-left',
    },
    {
      photo: 'figs',
      alt: t`Ripe figs on a linen cloth, one cut open`,
      name: t`Figs, almonds and honey`,
      text: t`From late summer until the tree says otherwise.`,
      price: 7,
      words: 'items-start justify-start pt-20 lg:pt-[15vh] [&>div]:w-[60%]',
      crop: 'object-center',
    },
  ]
}

/** How much of the way to the next dish the change takes. The rest is stillness. */
const change = 0.6

/**
 * One dish at a time. While the visitor scrolls, the screen stays: the light goes down
 * on one dish and comes up on the next. With reduced motion they follow each other.
 */
export function Dishes() {
  const { t } = useLingui()
  const dishes = useDishes()
  const still = useReducedMotion()
  const section = useRef<HTMLElement>(null)
  const { scrollYProgress } = useScroll({ target: section, offset: ['start start', 'end end'] })
  // Counted in dishes: 0 is the first, 1 the second, and halfway between them 0.5.
  const position = useTransform(() => scrollYProgress.get() * (dishes.length - 1))

  return (
    <section
      ref={section}
      id="menu"
      className="relative scroll-mt-0"
      style={still ? undefined : { height: `${dishes.length * 125}svh` }}
    >
      <h2 className="sr-only">{t`From the menu`}</h2>
      <div className={still ? '' : 'sticky top-0 h-svh overflow-hidden'}>
        {dishes.map((dish, index) =>
          still ? (
            <div key={dish.photo} className="relative h-svh overflow-hidden">
              <DishView dish={dish} />
            </div>
          ) : (
            <LitDish
              key={dish.photo}
              dish={dish}
              position={position}
              index={index}
            />
          ),
        )}
      </div>
    </section>
  )
}

interface LitDishProps {
  dish: Dish
  position: MotionValue<number>
  index: number
}

function LitDish({ dish, position, index }: LitDishProps) {
  // One goes dark before the next lights up, so two dishes never mix.
  const comes = [index - change / 2, index]
  const goes = [index + 1 - change, index + 1 - change / 2]

  const opacity = useTransform(position, [...comes, ...goes], [0, 1, 1, 0])
  const scale = useTransform(position, [...comes, ...goes], [1.06, 1, 1, 1.02])
  const y = useTransform(position, [...comes, ...goes], [56, 0, 0, -56])
  // Dark dishes stay readable for screen readers, but must not lie over the lit one.
  const pointerEvents = useTransform(opacity, (value) => (value > 0 ? 'auto' : 'none'))

  return (
    <motion.div style={{ opacity, pointerEvents }} className="absolute inset-0">
      <DishView dish={dish} photoStyle={{ scale }} wordsStyle={{ y }} />
    </motion.div>
  )
}

interface DishViewProps {
  dish: Dish
  photoStyle?: MotionStyle
  wordsStyle?: MotionStyle
}

function DishView({ dish, photoStyle, wordsStyle }: DishViewProps) {
  const { i18n } = useLingui()
  const price = new Intl.NumberFormat(intlLocale(i18n.locale), {
    style: 'currency',
    currency: 'EUR',
    maximumFractionDigits: 0,
  }).format(dish.price)

  return (
    <article className="absolute inset-0">
      <motion.div style={photoStyle} className="absolute inset-0">
        <FullPhoto name={dish.photo} alt={dish.alt} className={`${dish.crop} upright:object-top`} />
      </motion.div>
      <div
        className={`wrap absolute inset-0 flex py-10 lg:py-16 ${dish.words} upright:items-end upright:justify-start upright:pt-0 upright:[&>div]:w-full`}
      >
        <motion.div style={wordsStyle}>
          <h3 className="text-title">{dish.name}</h3>
          <p className="mt-6 max-w-[34ch] text-lead text-balance lg:mt-8">{dish.text}</p>
          <p className="mt-4 text-lead text-lime-dim tabular-nums">{price}</p>
        </motion.div>
      </div>
    </article>
  )
}
