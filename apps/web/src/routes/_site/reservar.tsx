import { Trans, useLingui } from '@lingui/react/macro'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { Beside } from '../../components/beside'
import { BookingForm, type Draft } from '../../components/booking-form'
import { OfflineNote, Retry } from '../../components/problem'
import { TableCaption } from '../../components/table-caption'
import { clams, cutAt, grill, room } from '../../film/scenes'
import type { Locale } from '../../i18n'
import { createBooking, serviceAt } from '../../lib/booking'
import { demoContact } from '../../lib/contact'
import { rulesQuery } from '../../lib/restaurant'

export const Route = createFileRoute('/_site/reservar')({ component: Book })

/** A table first. Then what is on it, by day and by night. */
const scenes = [cutAt(room, 0.36, 0.35), clams, cutAt(grill, 0.85)]

const empty: Draft = { ...demoContact, partySize: 2, tooMany: false }
/** Outlives the page, so that a look at the menu does not lose what was chosen. */
let kept = empty

function Book() {
  const { t, i18n } = useLingui()
  const { data: rules, errorUpdateCount, isFetching, refetch } = useQuery(rulesQuery)
  const [draft, setDraft] = useState(kept)
  const queryClient = useQueryClient()
  const navigate = useNavigate()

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
            kept = draft
            setDraft(draft)
          }}
          action={t`Book this table`}
          pendingAction={t`Booking…`}
          send={async (booking) => {
            const locale = i18n.locale as Locale
            const created = await createBooking({ ...booking, locale })
            kept = empty
            queryClient.setQueryData(['booking', created.manageToken], created.booking)
            // The private link itself is the confirmation, so that a reload shows it again
            // and going back does not lead to a form that was already sent.
            await navigate({
              to: '/reserva',
              hash: created.manageToken,
              state: { booking: 'booked' },
              replace: true,
            })
          }}
        />
      ) : errorUpdateCount > 0 ? (
        <Retry
          text={t`We could not load the booking calendar.`}
          onRetry={refetch}
          isRetrying={isFetching}
        />
      ) : (
        <p role="status" className="min-h-[60svh] text-lime-dim">
          <Trans>Loading the calendar…</Trans>
        </p>
      )}
    </Beside>
  )
}
