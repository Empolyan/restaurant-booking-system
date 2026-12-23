import { Trans, useLingui } from '@lingui/react/macro'
import { useQuery, type UseQueryResult } from '@tanstack/react-query'
import { Button, RadioButton, RadioField, RadioGroup } from 'react-aria-components'
import { intlLocale } from '../i18n'
import { nearbyDaysQuery, serviceAt, type Availability, type Slot } from '../lib/booking'
import { localParts, longDay, shortDay } from '../lib/dates'
import { goTo } from '../lib/focus'
import type { Rules } from '../lib/restaurant'
import { chipStyle } from './chip'
import { Retry, useProblemText } from './problem'

interface Props {
  rules: Rules
  availability: UseQueryResult<Availability>
  day: string | undefined
  partySize: number
  time: string | undefined
  token: string | undefined
  /** The id of the heading. */
  labelledBy: string
  onChange: (time: string) => void
  onDayChange: (day: string) => void
}

/** The free times of a day, or why there are none and which days are better. */
export function TimePicker(props: Props) {
  const { availability, day, partySize, time, labelledBy } = props
  const { t } = useLingui()
  const problemText = useProblemText()
  const { data, error, isFetching, isPlaceholderData, refetch } = availability

  if (!day) {
    return (
      <p className="max-w-[30ch] text-lime-dim">
        <Trans>Choose a day and the free times show up here.</Trans>
      </p>
    )
  }
  if (error) {
    const again = () => {
      goTo(labelledBy)
      return refetch()
    }
    return <Retry text={problemText(error)} onRetry={again} isRetrying={isFetching} />
  }

  const slots = data?.slots ?? []
  const count = slots.length
  const gone = count > 0 && time && !isPlaceholderData && !slots.some((slot) => slot.time === time)
  return (
    // While the next day loads, the times of the last one stay in their place.
    <div className={`transition-opacity duration-300 ${isPlaceholderData ? 'opacity-40' : ''}`}>
      <div role="status">
        {!data && (
          <p className="text-lime-dim">
            <Trans>Looking for free tables…</Trans>
          </p>
        )}
        {count > 0 && !isPlaceholderData && <p className="sr-only">{t`Free times: ${count}`}</p>}
        {data && count === 0 && (
          <WhyNot day={data.date} partySize={data.partySize} reason={data.reason} />
        )}
        {gone && (
          <p className="mb-5 max-w-[34ch] text-ochre-soft">
            <Trans>
              At {time} there is no table for {partySize}. Choose another time.
            </Trans>
          </p>
        )}
      </div>
      {count > 0 && <Times {...props} slots={slots} isDisabled={isPlaceholderData} />}
      {data && count === 0 && !isPlaceholderData && <NearbyDays {...props} day={day} />}
    </div>
  )
}

interface TimesProps extends Props {
  slots: Slot[]
  isDisabled: boolean
}

function Times({ rules, slots, time, labelledBy, onChange, isDisabled }: TimesProps) {
  const elsewhere = slots.some(({ time, startsAt }) => {
    const { timeZone } = Intl.DateTimeFormat().resolvedOptions()
    return localParts(startsAt, timeZone).time !== time
  })
  return (
    <RadioGroup
      aria-labelledby={labelledBy}
      value={time ?? null}
      onChange={onChange}
      isDisabled={isDisabled}
      className="flex flex-col gap-6"
    >
      {rules.services.map(({ name }) => {
        const own = slots.filter((slot) => serviceAt(slot.time, rules) === name)
        const id = `${labelledBy}-${name}`
        return (
          own.length > 0 && (
            <div key={name} role="group" aria-labelledby={id}>
              <p id={id} className="mb-3 text-lime-dim">
                {name === 'lunch' ? <Trans>Lunch</Trans> : <Trans>Dinner</Trans>}
              </p>
              <div className="grid max-w-md grid-cols-4 gap-2.5">
                {own.map((slot) => (
                  <RadioField key={slot.time} value={slot.time}>
                    <RadioButton className={`${chipStyle} !px-0`}>{slot.time}</RadioButton>
                  </RadioField>
                ))}
              </div>
            </div>
          )
        )
      })}
      {elsewhere && (
        <p className="text-[0.9375rem] text-lime-dim">
          <Trans>These are the times in Portugal.</Trans>
        </p>
      )}
    </RadioGroup>
  )
}

interface WhyNotProps {
  day: string
  partySize: number
  reason: Availability['reason']
}

function WhyNot({ day, partySize, reason }: WhyNotProps) {
  const { i18n } = useLingui()
  const name = longDay(day, intlLocale(i18n.locale))
  return (
    <p className="max-w-[34ch] first-letter:uppercase">
      {reason === 'fully_booked' && (
        <Trans>
          On {name} there is no table left for {partySize}.
        </Trans>
      )}
      {reason === 'too_late' && <Trans>It is too late to book for {name}.</Trans>}
      {reason === 'closed' && <Trans>We are closed on {name}.</Trans>}
      {reason === 'too_far_ahead' && <Trans>We are not taking bookings for {name} yet.</Trans>}
    </p>
  )
}

function NearbyDays(props: Props & { day: string }) {
  const { rules, day, partySize, token, labelledBy, onDayChange } = props
  const { i18n } = useLingui()
  const locale = intlLocale(i18n.locale)
  const { data: days } = useQuery(nearbyDaysQuery(day, partySize, rules, token))
  if (!days?.length) return null
  return (
    <div className="mt-6">
      <p className="mb-3 text-lime-dim">
        <Trans>Nearby days with a table</Trans>
      </p>
      <div className="flex flex-wrap gap-2.5">
        {days.map((near) => (
          <Button
            key={near}
            aria-label={longDay(near, locale)}
            className={chipStyle}
            onPress={() => {
              onDayChange(near)
              goTo(labelledBy)
            }}
          >
            {shortDay(near, locale)}
          </Button>
        ))}
      </div>
    </div>
  )
}
