import { Trans, useLingui } from '@lingui/react/macro'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, createFileRoute, useLocation, useNavigate, useRouter } from '@tanstack/react-router'
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Button } from 'react-aria-components'
import { Beside } from '../../components/beside'
import { BookingDetails, CalendarButton, EmailPreview, PrivateLink } from '../../components/booked'
import { BookingForm } from '../../components/booking-form'
import { buttonStyle } from '../../components/button'
import { CancelBooking } from '../../components/cancel-booking'
import { BookingOutline } from '../../components/outline'
import { OfflineNote, Retry, useProblemText } from '../../components/problem'
import { TableCaption } from '../../components/table-caption'
import { clams, cutAt, grill, pot, room } from '../../film/scenes'
import { intlLocale } from '../../i18n'
import {
  bookingQuery,
  changeBooking,
  getBooking,
  isAnswerLost,
  Problem,
  serviceAt,
  type Booking,
} from '../../lib/booking'
import { localParts, longDay } from '../../lib/dates'
import { changesTo, toDraft, type Draft } from '../../lib/draft'
import { goTo } from '../../lib/focus'
import { contact, rulesQuery, type Rules } from '../../lib/restaurant'
import { isToken } from '../../lib/token'

declare module '@tanstack/react-router' {
  interface HistoryState {
    /**
     * What the page of a booking shows: right after booking, after a change, or the form.
     * `earlier` is right after booking too, when a lost first attempt had already booked.
     */
    booking?: 'booked' | 'earlier' | 'changed' | 'form'
  }
}

export const Route = createFileRoute('/_site/reserva')({ component: PrivatePage })

/** The table, what is on it by day and by night, and a kitchen that goes on without you. */
const scenes = [cutAt(room, 0.36, 0.35), clams, cutAt(grill, 0.85), pot]

/** Another link is another booking, and nothing of this one may reach it. */
function PrivatePage() {
  const token = useLocation({ select: ({ hash }) => hash })
  return <Manage key={token} token={token} />
}

interface Edit {
  /** The booking when the form opened. It may change elsewhere in the meantime. */
  opened: Booking
  draft: Draft
}

/**
 * One booking, by its private link. The token is the fragment of the address, which
 * browsers never send to a server.
 */
function Manage({ token }: { token: string }) {
  const { t } = useLingui()
  const view = useLocation({ select: ({ state }) => state.booking })
  const problemText = useProblemText()
  const queryClient = useQueryClient()
  const rules = useQuery(rulesQuery)
  const booking = useQuery({ ...bookingQuery(token), enabled: isToken(token) })
  const [edit, setEdit] = useState<Edit>()
  /** Why the last action did nothing, when the booking had already changed elsewhere. */
  const [problem, setProblem] = useState<Error>()
  const update = (now: Booking, problem?: Error) => {
    queryClient.setQueryData(['booking', token], now)
    setProblem(problem)
  }
  const changing = view === 'form' && booking.data?.canChange === true
  // The form starts from the booking of that moment, and forgets everything when it is left.
  if (changing && booking.data && !edit) {
    setEdit({ opened: booking.data, draft: toDraft(booking.data) })
  }
  if (!changing && edit) setEdit(undefined)

  // The router leaves the scroll position alone when the address has a fragment.
  useLayoutEffect(() => {
    scrollTo(0, 0)
    document.getElementById('content')?.focus({ preventScroll: true })
  }, [view, booking.data?.status, booking.data?.canChange])

  const shown = edit?.draft ?? (booking.data && toDraft(booking.data))
  const service = changing && shown?.time && rules.data && serviceAt(shown.time, rules.data)
  const over = booking.data?.status === 'cancelled'
  const scene = over ? 3 : service ? (service === 'lunch' ? 1 : 2) : 0

  const failed = [rules, booking].find((query) => query.error)
  const unknown =
    !isToken(token) ||
    (booking.error instanceof Problem && booking.error.code === 'booking_not_found')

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
      {problem && (
        <p role="alert" className="mb-8 max-w-[52ch] text-danger">
          {problemText(problem)}
        </p>
      )}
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
        ) : booking.data && rules.data ? (
          edit ? (
            <Change
              token={token}
              rules={rules.data}
              edit={edit}
              onChange={(draft) => setEdit({ ...edit, draft })}
              onUpdate={update}
            />
          ) : (
            <Details
              token={token}
              booking={booking.data}
              rules={rules.data}
              seenAt={booking.dataUpdatedAt}
              onUpdate={update}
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
                onRetry={() => {
                  goTo('content')
                  return Promise.all([rules.refetch(), booking.refetch()])
                }}
                isRetrying={failed.isFetching}
              />
            ) : (
              <div role="status">
                <BookingOutline label={t`Loading your booking…`} />
              </div>
            )}
          </>
        )}
      </div>
    </Beside>
  )
}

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
  onUpdate: (booking: Booking, problem?: Error) => void
}

function Details({ token, booking, rules, seenAt, onUpdate }: DetailsProps) {
  const { t, i18n } = useLingui()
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
  const justBooked = view === 'booked' || view === 'earlier'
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
      {view === 'earlier' && (
        <p className="mt-6 max-w-[52ch] text-ochre-soft">
          <Trans>
            Your first attempt had already gone through, so this is what it asked for. You can change
            it here.
          </Trans>
        </p>
      )}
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
              <CancelBooking booking={booking} token={token} onDone={onUpdate} />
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
  edit: Edit
  onChange: (draft: Draft) => void
  onUpdate: (booking: Booking, problem?: Error) => void
}

function Change({ token, rules, edit, onChange, onUpdate }: ChangeProps) {
  const { t } = useLingui()
  const navigate = useNavigate()
  const router = useRouter()
  const queryClient = useQueryClient()
  /** The fields of an attempt whose answer was lost. */
  const unsure = useRef<string[]>([])
  /** Nobody could say either what became of it. */
  const isUnknown = useRef(false)
  useEffect(
    () => () => {
      if (isUnknown.current) void queryClient.resetQueries({ queryKey: ['booking', token] })
    },
    [queryClient, token],
  )

  return (
    <>
      <h1 className="mb-10 text-title">
        <Trans>What changes?</Trans>
      </h1>
      <BookingForm
        rules={rules}
        token={token}
        draft={edit.draft}
        onChange={onChange}
        action={t`Save the changes`}
        pendingAction={t`Saving…`}
        send={async (wish) => {
          const changes = changesTo(edit.opened, wish, unsure.current)
          if (Object.keys(changes).length === 0) return router.history.back()
          try {
            onUpdate(await changeBooking(token, changes))
            isUnknown.current = false
          } catch (error) {
            if (!(error instanceof Problem)) throw error
            if (isAnswerLost(error)) unsure.current = Object.keys(changes)
            // It may have been cancelled elsewhere, or the last moment has passed.
            const now = await getBooking(token).catch(() => undefined)
            isUnknown.current = now === undefined
            if (now?.canChange === false) return onUpdate(now, error)
            if (now) onUpdate(now)
            throw error
          }
          await navigate({ to: '.', hash: token, replace: true, state: { booking: 'changed' } })
        }}
      >
        <Button
          className={buttonStyle('quiet')}
          onPress={() => router.history.back()}
        >
          <Trans>Leave it as it is</Trans>
        </Button>
      </BookingForm>
    </>
  )
}
