import { useLingui } from '@lingui/react/macro'
import { intlLocale } from '../i18n'
import { longDay } from '../lib/dates'

interface Props {
  partySize: number
  tooMany?: boolean
  day: string | undefined
  time: string | undefined
}

/**
 * The table so far, on the photo beside the form. Every line has its place from the
 * start and lights up when it is known. Screen readers get the same from the form.
 */
export function TableCaption({ partySize, tooMany, day, time }: Props) {
  const { t, i18n } = useLingui()
  const table = partySize === 1 ? t`A table for one` : t`A table for ${partySize}`
  const lines = [
    { text: tooMany ? t`A large table` : table, known: true },
    { text: day ? longDay(day, intlLocale(i18n.locale)) : t`which day?`, known: Boolean(day) },
    { text: time ?? t`what time?`, known: Boolean(time) },
  ]
  return (
    <div
      aria-hidden="true"
      className="absolute inset-x-0 bottom-0 hidden bg-linear-to-t from-night from-10% via-night/85 via-55% to-transparent px-[clamp(1.5rem,4vw,5rem)] pt-32 pb-[7svh] font-display text-4xl leading-[1.15] font-[280] tracking-[-0.02em] lining-nums md:not-upright:block lg:text-5xl lg:leading-[1.12]"
    >
      {lines.map(({ text, known }, index) => (
        <p key={index} className={`transition-colors duration-700 ${known ? '' : 'text-carob-soft'}`}>
          {text}
        </p>
      ))}
    </div>
  )
}
