import { Trans, useLingui } from '@lingui/react/macro'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, createFileRoute, useLocation, useNavigate, useRouter } from '@tanstack/react-router'
import { useLayoutEffect, useState, type ReactNode } from 'react'
import { Button } from 'react-aria-components'
import { Beside } from '../../components/beside'
import { BookingDetails, CalendarButton, EmailPreview, PrivateLink } from '../../components/booked'
import { BookingForm, type Draft } from '../../components/booking-form'
import { buttonStyle } from '../../components/button'
import { CancelBooking } from '../../components/cancel-booking'
import { OfflineNote, Retry, useProblemText } from '../../components/problem'
import { TableCaption } from '../../components/table-caption'
import { clams, cutAt, grill, pot, room } from '../../film/scenes'
import { intlLocale } from '../../i18n'
import { bookingQuery, changeBooking, Problem, serviceAt, type Booking } from '../../lib/booking'
import { localParts, longDay } from '../../lib/dates'
import { contact, rulesQuery, type Rules } from '../../lib/restaurant'

declare module '@tanstack/react-router' {
  interface HistoryState {
    /** What the page of a booking shows: right after booking, after a change, or the form. */
    booking?: 'booked' | 'changed' | 'form'
  }
}

export const Route = createFileRoute('/_site/reserva')({ component: Manage })

/** The table, what is on it by day and by night, and a kitchen that goes on without you. */
const scenes = [cutAt(room, 0.36, 0.35), clams, cutAt(grill, 0.85), pot]

/**
 * One booking, by its private link. The token is the fragment of the address, which
 * browsers never send to a server.
 */
function Manage() {
  const { t } = useLingui()
  const { hash: token, state } = useLocation()
  const problemText = useProblemText()
  const rules = useQuery(rulesQuery)
  const booking = useQuery({ ...bookingQuery(token), enabled: token !== '' })
  const [draft, setDraft] = useState<Draft>()
  const view = state.booking
  const changing = view === 'form' && booking.data?.canChange === true

  // The router leaves the scroll position alone when the address has a fragment.
  useLayoutEffect(() => {
    scrollTo(0, 0)
    document.getElementById('content')?.focus({ preventScroll: true })
  }, [view, booking.data?.status])

  const shown = booking.data && ((changing && draft) || toDraft(booking.data))
  const service = changing && shown?.time && rules.data && serviceAt(shown.time, rules.data)
  const over = booking.data?.status === 'cancelled'
  const scene = over ? 3 : service ? (service === 'lunch' ? 1 : 2) : 0

  const failed = [rules, booking].find((query) => query.error)
  const unknown =
    booking.error instanceof Problem && booking.error.code === 'booking_not_found'

  return (
    <Beside
      scenes={scenes}
      active={scene}
      caption={
        shown &&
        !over && (
          <TableCaption
            partySize={shown.partySize}
            tooMany={shown.tooMany}
            day={shown.day}
            time={shown.time}
          />
        )
      }
    >
      <title>{t`Your booking · Vagar`}</title>
      <OfflineNote />
      {/* Another key is another element, so the words of every view fade in. */}
      <div
        key={`${view} ${booking.data?.status}`}
        className="transition-opacity duration-500 motion-reduce:transition-none starting:opacity-0"
      >
        {token === '' ? (
          <Nothing title={t`The link is missing something`}>
            <Trans>
              To see your booking, open the whole private link that you got when you booked.
            </Trans>
          </Nothing>
        ) : unknown ? (
          <Nothing title={t`We cannot find this booking`}>
            <Trans>
              Check that you have the whole link. If it still does not work, call us on{' '}
              <span className="whitespace-nowrap">{contact.phone}</span>.
            </Trans>
          </Nothing>
        ) : shown && rules.data ? (
          changing ? (
            <Change token={token} rules={rules.data} draft={shown} onChange={setDraft} />
          ) : (
            <Details
              token={token}
              booking={booking.data}
              rules={rules.data}
              seenAt={booking.dataUpdatedAt}
            />
          )
        ) : (
          <>
            <h1 className="mb-6 text-title">
              <Trans>Your table</Trans>
            </h1>
            {failed?.error ? (
              <Retry
                text={problemText(failed.error)}
                onRetry={() => Promise.all([rules.refetch(), booking.refetch()])}
                isRetrying={failed.isFetching}
              />
            ) : (
              <p role="status" className="min-h-[50svh] text-lime-dim">
                <Trans>Loading your booking…</Trans>
              </p>
            )}
          </>
        )}
      </div>
    </Beside>
  )
}

const toDraft = (booking: Booking): Draft => ({
  tooMany: false,
  partySize: booking.partySize,
  day: booking.date,
  time: booking.time,
  name: booking.name,
  email: booking.email,
  phone: booking.phone,
  notes: booking.notes ?? '',
})

/** There is no booking to show, only a way on. */
function Nothing({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex min-h-[50svh] flex-col items-start">
      <h1 className="text-title">{title}</h1>
      <p className="mt-6 max-w-[40ch] text-lead">{children}</p>
      <Link to="/reservar" className={`mt-8 ${buttonStyle()}`}>
        <Trans>Book a table</Trans>
      </Link>
    </div>
  )
}

interface DetailsProps {
  token: string
  booking: Booking
  rules: Rules
  /** When the server last told us about it, in milliseconds. */
  seenAt: number
}

function Details({ token, booking, rules, seenAt }: DetailsProps) {
  const { t, i18n } = useLingui()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const view = useLocation({ select: ({ state }) => state.booking })
  const locale = intlLocale(i18n.locale)
  const day = longDay(booking.date, locale)
  const { time, status, canChange } = booking

  if (status === 'cancelled') {
    return (
      <Nothing title={t`Booking cancelled`}>
        <Trans>
          Your table on {day} at {time} is free again. Maybe another day?
        </Trans>
      </Nothing>
    )
  }

  const ended = new Date(booking.endsAt).getTime() <= seenAt
  if (status === 'completed' || status === 'no_show' || (ended && status === 'confirmed')) {
    return (
      <Nothing title={t`This booking is over`}>
        <Trans>
          It was for {day} at {time}. Come back soon.
        </Trans>
      </Nothing>
    )
  }

  const deadline = localParts(booking.changeDeadline, rules.timezone)
  const lastDay = longDay(deadline.date, locale)
  const justBooked = view === 'booked'
  const title =
    status === 'seated'
      ? t`You are at the table`
      : justBooked
        ? t`The table is yours`
        : view === 'changed'
          ? t`All changed`
          : t`Your table`

  return (
    <>
      <h1 className="text-title">{title}</h1>
      <BookingDetails booking={booking} rules={rules} />
      {status === 'confirmed' && (
        <>
          <div className="mt-10 flex flex-wrap items-center gap-x-5 gap-y-3">
            {justBooked && <CalendarButton booking={booking} />}
            {canChange && (
              <Button
                className={buttonStyle(justBooked ? 'quiet' : 'primary')}
                onPress={() => navigate({ to: '.', hash: token, state: { booking: 'form' } })}
              >
                <Trans>Change the booking</Trans>
              </Button>
            )}
            {!justBooked && <CalendarButton booking={booking} quiet />}
            {canChange && (
              <CancelBooking
                booking={booking}
                token={token}
                onCancelled={(cancelled) =>
                  queryClient.setQueryData(['booking', token], cancelled)
                }
              />
            )}
          </div>
          <p className="mt-6 max-w-[48ch] text-lime-dim">
            {canChange ? (
              <Trans>
                You can change or cancel until {lastDay}, {deadline.time}.
              </Trans>
            ) : (
              <Trans>
                It is too late to change or cancel here. If something comes up, call us on{' '}
                <span className="whitespace-nowrap">{contact.phone}</span>.
              </Trans>
            )}
          </p>
        </>
      )}
      {justBooked && (
        <>
          <PrivateLink />
          <EmailPreview booking={booking} rules={rules} />
        </>
      )}
    </>
  )
}

interface ChangeProps {
  token: string
  rules: Rules
  draft: Draft
  onChange: (draft: Draft | undefined) => void
}

function Change({ token, rules, draft, onChange }: ChangeProps) {
  const { t } = useLingui()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const router = useRouter()

  return (
    <>
      <h1 className="mb-10 text-title">
        <Trans>What changes?</Trans>
      </h1>
      <BookingForm
        rules={rules}
        token={token}
        draft={draft}
        onChange={onChange}
        action={t`Save the changes`}
        pendingAction={t`Saving…`}
        send={async (change) => {
          const changed = await changeBooking(token, change)
          queryClient.setQueryData(['booking', token], changed)
          onChange(undefined)
          await navigate({ to: '.', hash: token, replace: true, state: { booking: 'changed' } })
        }}
      >
        <Button
          className={buttonStyle('quiet')}
          onPress={() => {
            onChange(undefined)
            router.history.back()
          }}
        >
          <Trans>Leave it as it is</Trans>
        </Button>
      </BookingForm>
    </>
  )
}
