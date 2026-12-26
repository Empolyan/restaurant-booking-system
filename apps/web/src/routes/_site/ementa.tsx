import { Trans, useLingui } from '@lingui/react/macro'
import { Link, createFileRoute } from '@tanstack/react-router'
import { useEffect, useRef, useState, type RefObject } from 'react'
import {
  Button,
  CheckboxButton,
  CheckboxField,
  CheckboxGroup,
  Disclosure,
  DisclosurePanel,
  Label,
} from 'react-aria-components'
import { Beside, photoAbove } from '../../components/beside'
import { buttonStyle } from '../../components/button'
import { chipStyle } from '../../components/chip'
import { NextTable } from '../../components/next-table'
import { ScenePicture } from '../../film/film'
import { bread, cutAt, figs, grill, pot, room, type Scene } from '../../film/scenes'
import { intlLocale } from '../../i18n'
import { useMedia } from '../../lib/motion'
import { allergenKeys, allergens, menu, type Allergen, type Dish } from '../../lib/menu'
import { euros } from '../../lib/money'

export const Route = createFileRoute('/_site/ementa')({ component: Menu })

/** One photo for each part of the menu, in the same order. */
const scenes = [bread, cutAt(grill, 0.85), pot, cutAt(figs, 0.62), cutAt(room, 0.36, 0.35)]

const dishes = menu.flatMap((part) => part.dishes)

function Menu() {
  const { t } = useLingui()
  const [avoided, setAvoided] = useState<Allergen[]>([])
  const parts = useRef<HTMLDivElement>(null)
  const active = useCurrentPart(parts)
  const withPhotos = useMedia(photoAbove)

  return (
    <Beside scenes={scenes} active={active}>
      <title>{t`Menu · Vagar`}</title>
      <meta name="description" content={t`The menu of Vagar, with prices and allergens: grilled fish, clay pots and sweets from the Algarve.`} />
      <h1 className="text-title">
        <Trans>Menu</Trans>
      </h1>
      <p className="mt-6 max-w-[34ch] text-lead text-balance">
        <Trans>Prices include VAT. You only pay for the bread if you want it.</Trans>
      </p>
      <Allergies avoided={avoided} onChange={setAvoided} />
      <div ref={parts} className="mt-16 flex flex-col gap-20 lg:mt-24 lg:gap-28">
        {menu.map(({ id, name, dishes }, index) => (
          <section key={id} aria-labelledby={id}>
            {withPhotos && index > 0 && <PhotoAbove scene={scenes[index]} />}
            <h2 id={id} className="relative text-4xl lg:text-5xl">
              {t(name)}
            </h2>
            <ul className="mt-8 flex flex-col gap-7 lg:mt-10">
              {dishes.map((dish) => (
                <DishRow key={dish.name.id} dish={dish} avoided={avoided} />
              ))}
            </ul>
          </section>
        ))}
      </div>
      <div className="mt-20 flex flex-wrap items-center gap-x-7 gap-y-3 lg:mt-28">
        <Link to="/reservar" className={buttonStyle()}>
          <Trans>Book a table</Trans>
        </Link>
        <NextTable />
      </div>
    </Beside>
  )
}

/** Without room beside the menu, every part begins with its photo. */
function PhotoAbove({ scene }: { scene: Scene | undefined }) {
  if (!scene) return null
  return (
    <div className="relative left-1/2 -mb-10 aspect-4/3 max-h-[46svh] w-screen -translate-x-1/2 overflow-hidden">
      <ScenePicture scene={scene} alt="" />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-linear-to-t from-night from-8% via-transparent via-60% to-night"
      />
    </div>
  )
}

/** Dishes to avoid stay in their place, with the light turned down. */
function DishRow({ dish, avoided }: { dish: Dish; avoided: Allergen[] }) {
  const { t, i18n } = useLingui()
  const off = dish.contains.some((allergen) => avoided.includes(allergen))
  const light = `transition-colors duration-500 ${off ? 'text-lime/50' : ''}`
  const contents = new Intl.ListFormat(intlLocale(i18n.locale)).formatToParts(dish.contains)
  const list = contents.map(({ type, value }) => {
    if (type === 'literal') return value
    const allergen = value as Allergen
    return (
      <span key={value} className={avoided.includes(allergen) ? 'font-semibold text-lime' : ''}>
        {t(allergens[allergen])}
      </span>
    )
  })
  return (
    <li>
      <div className={`flex items-baseline justify-between gap-6 ${light}`}>
        <h3 className="text-2xl font-[340] tracking-[-0.015em]">{t(dish.name)}</h3>
        <p className="font-display text-2xl font-[340] whitespace-nowrap lining-nums tabular-nums">
          {euros(dish.price, i18n.locale)}
        </p>
      </div>
      <p className={`mt-1 max-w-[52ch] ${light}`}>{t(dish.text)}</p>
      <p className="mt-1 text-[0.9375rem] text-lime-dim">
        {dish.contains.length > 0 ? (
          <Trans>Contains {list}.</Trans>
        ) : (
          <Trans>None of the 14 allergens.</Trans>
        )}
      </p>
    </li>
  )
}

interface AllergiesProps {
  avoided: Allergen[]
  onChange: (avoided: Allergen[]) => void
}

function Allergies({ avoided, onChange }: AllergiesProps) {
  const { t } = useLingui()
  const total = dishes.length
  const left = dishes.filter((dish) => !dish.contains.some((one) => avoided.includes(one))).length
  return (
    <Disclosure className="mt-8">
      <Button slot="trigger" className={buttonStyle('quiet')}>
        <Trans>Do you have an allergy?</Trans>
      </Button>
      <DisclosurePanel className="-mx-2 h-(--disclosure-panel-height) overflow-clip transition-[height] duration-300 ease-calm motion-reduce:transition-none">
        <CheckboxGroup
          value={avoided}
          onChange={(value) => onChange(value as Allergen[])}
          className="px-2 pt-7"
        >
          <Label className="text-lead">
            <Trans>What should we leave out?</Trans>
          </Label>
          <div className="mt-4 flex flex-wrap gap-2.5">
            {allergenKeys.map((key) => (
              <CheckboxField key={key} value={key}>
                <CheckboxButton className={chipStyle}>{t(allergens[key])}</CheckboxButton>
              </CheckboxField>
            ))}
          </div>
        </CheckboxGroup>
        <div className="px-2 pt-5 pb-1 text-lime-dim">
          <p role="status" className="text-lime">
            {avoided.length > 0 && (
              <Trans>
                You can order {left} of {total}. The others are in the shade.
              </Trans>
            )}
          </p>
          <p className="max-w-[52ch]">
            <Trans>
              Everything is cooked in the same kitchen. If your allergy is serious, tell us before you
              order.
            </Trans>
          </p>
        </div>
      </DisclosurePanel>
    </Disclosure>
  )
}

/** The last part whose start has come up to the middle of the screen. */
function useCurrentPart(list: RefObject<HTMLElement | null>) {
  const [current, setCurrent] = useState(0)
  useEffect(() => {
    const update = () => {
      const parts = [...(list.current?.children ?? [])]
      const begun = parts.filter((part) => part.getBoundingClientRect().top < innerHeight * 0.55)
      setCurrent(Math.max(0, begun.length - 1))
    }
    update()
    addEventListener('scroll', update, { passive: true })
    return () => removeEventListener('scroll', update)
  }, [list])
  return current
}
