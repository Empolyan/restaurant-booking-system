import { Trans, useLingui } from '@lingui/react/macro'
import { useQuery } from '@tanstack/react-query'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'
import { Beside } from '../../components/beside'
import { BookingForm } from '../../components/booking-form'
import { FormOutline } from '../../components/outline'
import { OfflineNote, Retry } from '../../components/problem'
import { TableCaption } from '../../components/table-caption'
import { clams, cutAt, grill, room } from '../../film/scenes'
import type { Locale } from '../../i18n'
import { createBooking, serviceAt } from '../../lib/booking'
import { demoContact } from '../../lib/contact'
import { changesTo, type Draft } from '../../lib/draft'
import { goTo } from '../../lib/focus'
import { queryClient } from '../../lib/query-client'
import { rulesQuery } from '../../lib/restaurant'
import { newToken } from '../../lib/token'

export const Route = createFileRoute('/_site/reservar')({
  // Not awaited: the page shows at once, and the rules arrive while it opens.
  loader: () => void queryClient.prefetchQuery(rulesQuery),
  component: Book,
})

/** A table first. Then what is on it, by day and by night. */
const scenes = [cutAt(room, 0.36, 0.35), clams, cutAt(grill, 0.85)]

const empty: Draft = { ...demoContact, partySize: 2, tooMany: false }
const newAttempt = () => ({
  draft: empty,
  /** The same until it worked, so that the server knows every try as one booking. */
  manageToken: newToken(),
})
/** Outlives the page: after a look at the menu, everything is still chosen and nothing books twice. */
let kept = newAttempt()

function Book() {
  const { t, i18n } = useLingui()
  const { data: rules, errorUpdateCount, isFetching, refetch } = useQuery(rulesQuery)
  const [{ draft, manageToken }, setAttempt] = useState(kept)
  const navigate = useNavigate()

  // The button to try again disappears together with the problem.
  const retried = useRef(false)
  useEffect(() => {
    if (rules && retried.current) goTo('people')
    retried.current = false
  }, [rules])

  const service = rules && draft.time && serviceAt(draft.time, rules)
  const scene = service ? (service === 'lunch' ? 1 : 2) : 0

  return (
    <Beside
      scenes={scenes}
      active={scene}
      caption={
        <TableCaption
          partySize={draft.partySize}
          tooMany={draft.tooMany}
          day={draft.day}
          time={draft.time}
        />
      }
    >
      <title>{t`Book a table · Vagar`}</title>
      <meta name="description" content={t`Book a table at Vagar in a minute, without an account. A demonstration that shows only times that are free.`} />
      <h1 className="text-title">
        <Trans>When are you coming?</Trans>
      </h1>
      <p className="mt-5 mb-10 text-lead">
        <Trans>No account and no card needed.</Trans>
      </p>
      <OfflineNote />
      {rules ? (
        <BookingForm
          rules={rules}
          draft={draft}
          onChange={(draft) => {
            const next = { draft, manageToken }
            setAttempt(next)
            // Once it is booked, the next attempt is another one, whatever is still typed here.
            if (kept.manageToken === manageToken) kept = next
          }}
          action={t`Book this table`}
          pendingAction={t`Booking…`}
          send={async (wish) => {
            const locale = i18n.locale as Locale
            const booking = await createBooking({ ...wish, locale, manageToken })
            // An attempt whose answer was lost had already booked, before the wish changed.
            const earlier = Object.keys(changesTo(booking, wish)).length > 0
            kept = newAttempt()
            queryClient.setQueryData(['booking', manageToken], booking)
            // The private link itself is the confirmation, so that a reload shows it again
            // and going back does not lead to a form that was already sent.
            await navigate({
              to: '/reserva',
              hash: manageToken,
              state: { booking: earlier ? 'earlier' : 'booked' },
              replace: true,
            })
          }}
        />
      ) : errorUpdateCount > 0 ? (
        <Retry
          text={t`We could not load the booking calendar.`}
          onRetry={() => {
            retried.current = true
            return refetch()
          }}
          isRetrying={isFetching}
        />
      ) : (
        <div role="status">
          <FormOutline label={t`Loading the calendar…`} />
        </div>
      )}
    </Beside>
  )
}
