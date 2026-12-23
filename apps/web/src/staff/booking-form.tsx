import { Trans, useLingui } from '@lingui/react/macro'
import { parseDate } from '@internationalized/date'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useBlocker, useRouter } from '@tanstack/react-router'
import { useEffect, useRef, useState, type SubmitEvent } from 'react'
import {
  Button,
  DateInput,
  DatePicker,
  DateSegment,
  Dialog,
  Group,
  Heading,
  Label,
  ListBox,
  ListBoxItem,
  Modal,
  ModalOverlay,
  Popover,
  Select,
  SelectValue,
  TextArea,
  TextField as AriaTextField,
} from 'react-aria-components'
import { TextField } from '../components/text-field'
import { intlLocale } from '../i18n'
import type { Rules } from '../lib/restaurant'
import { Failure, api, dayQuery, read, sendNow, sessionQuery, type Booking } from './api'
import { Calendar } from './calendar'
import { Choice, Choices } from './choices'
import {
  changesTo,
  contactProblems,
  draftOf,
  emptyDraft,
  isDifferent,
  keepUp,
  newBooking,
  tableFor,
  withContactOf,
  type Draft,
} from './draft'
import { useFailureText } from './failure-text'
import { Icon } from './icon'
import { dashboardRoute, usePanel } from './navigation'
import { notify } from './notices'
import { PanelFrame } from './panel'
import { lastPress } from './press-guard'
import { isActive, startTimes } from './service'
import { useStatusChange } from './status-change'
import { actionStyle, plainStyle } from './style'
import { addDays, formatDate, minutesOf, nowOn, timeOf, useClock, weekdayNumber } from './time'
import { useWords } from './words'

const fieldStyle =
  'rounded-lg border border-lime/45 bg-lime/5 px-4 transition-colors hover:border-lime/70'

interface BookingFormProps {
  /** The day on screen, where a new booking starts. */
  date: string
  rules: Rules
  /** The booking to change, as it was when the form opened. Without it, the form makes a new one. */
  booking?: Booking
}

/**
 * In the order of a phone call: how many, when, and then who. It asks for the
 * day by itself, because the booking can be for another one than is on screen.
 */
export function BookingForm({ date, rules, booking }: BookingFormProps) {
  const { t, i18n } = useLingui()
  const words = useWords()
  const failureText = useFailureText()
  const clock = useClock()
  const router = useRouter()
  const { close } = usePanel()
  const { mesa, hora } = dashboardRoute.useSearch()
  const { data: session } = useQuery(sessionQuery)
  const queryClient = useQueryClient()
  const form = useRef<HTMLFormElement>(null)
  const saved = useRef(false)

  const [initial, setInitial] = useState<Draft>(() =>
    booking
      ? draftOf(booking)
      : {
          ...emptyDraft(openDay(date < clock.date ? clock.date : date, rules)),
          tableId: mesa,
          time: hora === undefined ? undefined : minutesOf(hora),
        },
  )
  const [draft, setDraft] = useState(initial)
  const [tried, setTried] = useState(false)
  const set = (change: Partial<Draft>) => setDraft((before) => ({ ...before, ...change }))

  const isPossibleDate = draft.date >= clock.date && draft.date < '2100' || draft.date === booking?.date
  const { data: day, error: dayError } = useQuery({
    ...dayQuery(draft.date),
    enabled: isPossibleDate,
  })

  // Colleagues work on the same bookings, so this one may be closed or gone by now.
  const { data: home } = useQuery({
    ...dayQuery(booking?.date ?? draft.date),
    enabled: booking !== undefined,
    // The screen behind the form asks often enough for both.
    refetchInterval: false,
  })
  const current = home ? home.bookings.find(({ id }) => id === booking?.id) : booking
  const isMoved = booking !== undefined && current === undefined
  const isClosed = current !== undefined && !isActive(current)
  const isNew = booking === undefined || isClosed

  const [isRenewed, setIsRenewed] = useState(false)
  const renewed = !isNew && current && draftOf(current)
  if (renewed && isDifferent(initial, renewed)) {
    setDraft(keepUp(initial, draft, renewed))
    setInitial(renewed)
    setIsRenewed(true)
  }

  const moving = !isNew && draft.date === current?.date ? current : undefined
  const starts = day ? startTimes(day, rules, draft.partySize, nowOn(draft.date, clock), moving) : []
  const start = starts.find(({ time }) => time === draft.time)
  const table = tableFor(draft, start, moving)
  const asked = table && table.id === draft.tableId ? table.id : undefined
  // The demo sees a masked contact, which is neither right nor its to change.
  const isHidden = (current ?? booking)?.contactHidden ?? false
  const problems = isHidden ? undefined : contactProblems(draft)
  const locale = intlLocale(i18n.locale)
  const longDate = (value: string) => formatDate(value, locale, clock.date.slice(0, 4))

  const save = useMutation({
    ...sendNow,
    mutationFn: async (time: number) => {
      if (isNew) {
        return read(api.POST('/api/staff/bookings', { body: newBooking(draft, time, asked) }))
      }
      const sent = isHidden ? withContactOf(draft, initial) : draft
      const changes = changesTo(initial, sent, time, asked)
      // On another day it comes back to where the form says. The rest stays as it is by now.
      const body = isMoved ? { ...changes, date: draft.date, time: timeOf(time) } : changes
      if (Object.keys(body).length === 0) return current ?? booking
      const params = { path: { id: booking.id } }
      return read(api.PATCH('/api/staff/bookings/{id}', { params, body }))
    },
    onMutate: lastPress,
    // Also after a refusal: someone else was faster, and the free times are others now.
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['staff', 'day'] }),
    onSuccess: async ({ id, date: on, time, tableId }, _time, hold) => {
      saved.current = true
      hold()
      notify({ text: t`Saved: table ${tableId}, ${longDate(on)}, ${time}` })
      await router.navigate({
        to: '/painel',
        search: ({ vista }) => ({ vista, dia: on === clock.date ? undefined : on, reserva: id }),
        state: (state) => state,
        replace: true,
        resetScroll: false,
      })
    },
  })
  const refusal = save.error instanceof Failure ? save.error : undefined
  // Both are said elsewhere: by the question to sign in again, and by what happened meanwhile.
  const isSaidElsewhere =
    refusal?.code === 'not_signed_in' || (refusal?.code === 'booking_not_active' && isClosed)

  // The first question can be answered at once.
  useEffect(() => {
    form.current?.querySelector<HTMLElement>('input:checked')?.focus({ preventScroll: true })
  }, [])

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    setTried(true)
    const wrong = !table ? 'time' : (['name', 'phone', 'email'] as const).find((name) => problems?.[name])
    if (wrong === undefined && draft.time !== undefined) return save.mutate(draft.time)
    form.current?.querySelector<HTMLElement>(`[name=${wrong}]:not(:disabled)`)?.focus()
  }

  function findTimeProblem() {
    if (!isPossibleDate) return t`Choose today or a later day.`
    if (!day) return undefined
    if (day.closed) return t`The restaurant is closed on this day.`
    if (starts.length === 0) return t`There are no more times on this day.`
    const people = words.people(draft.partySize)
    if (starts.every(({ tables }) => tables.length === 0)) {
      return t`No table is free for ${people} on this day.`
    }
    if (draft.time === undefined) return tried ? t`Choose a time.` : undefined
    return table ? undefined : t`No table is free for ${people} at ${timeOf(draft.time)}.`
  }

  return (
    <PanelFrame title={booking ? t`Change booking` : t`New booking`}>
      <form ref={form} noValidate onSubmit={submit} className="flex flex-col gap-6">
        <Choices
          label={t`People`}
          name="people"
          orientation="horizontal"
          value={String(draft.partySize)}
          onChange={(value) => set({ partySize: Number(value) })}
        >
          <div
            className="grid grid-cols-8 gap-1.5"
            onKeyDown={({ key, currentTarget }) => {
              const answer = currentTarget.querySelector<HTMLElement>(`input[value="${CSS.escape(key)}"]`)
              if (!answer) return
              set({ partySize: Number(key) })
              answer.focus()
            }}
          >
            {Array.from({ length: rules.partySize.max }, (_, i) => String(i + 1)).map((size) => (
              <Choice key={size} value={size}>
                {size}
              </Choice>
            ))}
          </div>
        </Choices>

        <DatePicker
          value={parseDate(draft.date)}
          onChange={(value) => value && set({ date: value.toString() })}
          minValue={parseDate(booking && booking.date < clock.date ? booking.date : clock.date)}
          firstDayOfWeek="mon"
          className="flex flex-col gap-1.5"
        >
          <Label className="font-medium">{t`Day`}</Label>
          <Group className={`flex min-h-13 items-center !pr-1.5 ${fieldStyle}`}>
            <DateInput className="flex tabular-nums">
              {(segment) => (
                <DateSegment
                  segment={segment}
                  className="rounded px-0.5 outline-offset-0 data-focused:bg-lime data-focused:text-carob data-focused:outline-none"
                />
              )}
            </DateInput>
            <span className="ml-3 text-lime-dim">{weekdayOf(draft.date, locale)}</span>
            <Button aria-label={t`Choose a day`} className={`${plainStyle} ml-auto min-w-11 justify-center`}>
              <Icon name="down" />
            </Button>
          </Group>
          <Popover className="rounded-2xl border border-lime/20 bg-night p-4 shadow-2xl shadow-black">
            <Dialog className="outline-none">
              <Calendar />
            </Dialog>
          </Popover>
        </DatePicker>

        <div className="flex flex-col gap-3">
          {day && starts.length > 0 && (
            <Choices
              label={t`Time`}
              name="time"
              orientation="horizontal"
              value={draft.time === undefined ? null : String(draft.time)}
              onChange={(value) => set({ time: Number(value) })}
              aria-describedby="time-problem"
            >
              {day.services.map(({ name, opens, closes }) => {
                const own = starts.filter(({ time }) => time >= opens && time < closes)
                return (
                  own.length > 0 && (
                    <div key={name} className="flex flex-col gap-1.5 pb-1.5">
                      <span className="text-sm text-lime-dim">{words.service(name)}</span>
                      <div className="grid grid-cols-4 gap-1.5">
                        {own.map(({ time, tables }) => (
                          <Choice key={time} value={String(time)} isDisabled={tables.length === 0}>
                            {timeOf(time)}
                          </Choice>
                        ))}
                      </div>
                    </div>
                  )
                )
              })}
            </Choices>
          )}
          {!day && isPossibleDate && (
            <p className={dayError ? 'font-medium text-danger' : 'text-lime-dim'}>
              {dayError ? failureText(dayError) : t`Looking for free times`}
            </p>
          )}
          <p id="time-problem" role="status" className="font-medium text-danger empty:hidden">
            {findTimeProblem()}
          </p>
          {refusal && refusal.suggestions.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <span>
                <Trans>Still free:</Trans>
              </span>
              {refusal.suggestions.map(({ time }) => (
                <Button
                  key={time}
                  className={`${actionStyle('quiet')} !px-4 tabular-nums`}
                  onPress={() => {
                    set({ time: minutesOf(time) })
                    save.reset()
                  }}
                >
                  {time}
                </Button>
              ))}
            </div>
          )}
        </div>

        {start && table && (
          <Select
            value={asked ?? 'any'}
            onChange={(value) => set({ tableId: typeof value === 'number' ? value : undefined })}
            className="flex flex-col gap-1.5"
          >
            <Label className="font-medium">{t`Table`}</Label>
            <Button className={`flex min-h-13 cursor-pointer items-center justify-between ${fieldStyle}`}>
              <SelectValue className="tabular-nums" />
              <Icon name="down" className="size-5 text-lime-dim" />
            </Button>
            {draft.tableId !== undefined && asked === undefined && (
              <p role="status" className="text-lime-dim">
                <Trans>
                  Table {draft.tableId} does not work for this party at this time, so it gets another.
                </Trans>
              </p>
            )}
            <Popover className="w-(--trigger-width) overflow-y-auto rounded-xl border border-lime/20 bg-night p-1.5 shadow-2xl shadow-black">
              <ListBox className="outline-none">
                <TableOption id="any">
                  {t`Automatic: table ${tableFor({ ...draft, tableId: undefined }, start, moving)?.id}`}
                </TableOption>
                {start.tables.map(({ id, seats }) => (
                  <TableOption key={id} id={id}>
                    {`${t`Table ${id}`}, ${words.seats(seats)}`}
                  </TableOption>
                ))}
              </ListBox>
            </Popover>
          </Select>
        )}

        {isHidden ? (
          <p className="text-lime-dim">
            <Trans>
              The demo hides the name, contacts and notes of real visitors, so they stay as they are.
            </Trans>
          </p>
        ) : (
          <>
            {session?.user.role === 'demo' && (
              <p className="text-lime-dim">
                <Trans>This is a demo that everyone can open, so make up the name and contacts.</Trans>
              </p>
            )}
            <TextField
              name="name"
              label={t`Name`}
              autoComplete="off"
              validationBehavior="aria"
              isRequired
              maxLength={rules.maxLength.name}
              value={draft.name}
              onChange={(name) => set({ name })}
              error={tried && problems?.name ? t`Write the name of the guest.` : undefined}
            />
            <TextField
              name="phone"
              type="tel"
              label={t`Phone (optional)`}
              autoComplete="off"
              validationBehavior="aria"
              value={draft.phone}
              onChange={(phone) => set({ phone })}
              error={tried && problems?.phone ? t`Check the number.` : undefined}
            />
            <TextField
              name="email"
              type="email"
              label={t`Email (optional)`}
              autoComplete="off"
              validationBehavior="aria"
              maxLength={rules.maxLength.email}
              value={draft.email}
              onChange={(email) => set({ email })}
              error={tried && problems?.email ? t`Check the address.` : undefined}
            />
            <AriaTextField
              name="notes"
              maxLength={rules.maxLength.notes}
              value={draft.notes}
              onChange={(notes) => set({ notes })}
              className="flex flex-col gap-1.5"
            >
              <Label className="font-medium">{t`Notes (optional)`}</Label>
              <TextArea rows={2} className={`field-sizing-content py-3 ${fieldStyle}`} />
            </AriaTextField>
          </>
        )}

        {/* On very low screens, such as at 400% zoom, it would cover most of the form. */}
        <div className="-mx-1 flex flex-col gap-3 border-t border-lime/15 bg-night px-1 pt-3 [@media(min-height:28rem)]:sticky [@media(min-height:28rem)]:-bottom-px pb-[max(1rem,env(safe-area-inset-bottom))]">
          <Meanwhile current={current} isMoved={isMoved} isRenewed={isRenewed} />
          {save.isError && !isSaidElsewhere && (
            <p role="alert" className="font-medium text-danger">
              {failureText(save.error)}
            </p>
          )}
          {/* To read out before hanging up. */}
          <p className="tabular-nums">
            {[
              words.people(draft.partySize),
              longDate(draft.date),
              draft.time !== undefined && timeOf(draft.time),
              table && t`table ${table.id}`,
            ]
              .filter(Boolean)
              .join(', ')}
          </p>
          <div className="flex gap-2">
            {/* A closed booking cannot change, and a hidden contact cannot go along to a new one. */}
            {!(isClosed && isHidden) && (
              <Button type="submit" isPending={save.isPending} className={`${actionStyle()} flex-1`}>
                {isClosed ? <Trans>Save as a new one</Trans> : <Trans>Save booking</Trans>}
              </Button>
            )}
            <Button className={actionStyle('quiet')} onPress={close}>
              <Trans>Cancel</Trans>
            </Button>
          </div>
        </div>
      </form>
      <LeaveQuestion isDirty={() => !saved.current && isDifferent(initial, draft)} />
    </PanelFrame>
  )
}

interface MeanwhileProps {
  current: Booking | undefined
  isMoved: boolean
  isRenewed: boolean
}

/** What a colleague did to the booking while someone was writing, and the way back if there is one. */
function Meanwhile({ current, isMoved, isRenewed }: MeanwhileProps) {
  const { t } = useLingui()
  const change = useStatusChange()

  const happened = () => {
    if (isMoved) {
      return t`This booking has moved to another day meanwhile. Saving brings it back to the day and time you see here.`
    }
    switch (current?.status) {
      case 'cancelled':
        return t`Someone cancelled this booking meanwhile.`
      case 'no_show':
        return t`Someone noted meanwhile that these guests did not come.`
      case 'completed':
        return t`Someone noted meanwhile that these guests have left.`
    }
    if (isRenewed) {
      return t`Someone changed this booking meanwhile. What you had not touched is up to date here.`
    }
  }
  const text = happened()

  return (
    <div role="alert" className="flex flex-col items-start gap-3 empty:hidden">
      {text && <p className="font-medium text-ochre">{text}</p>}
      {text && current?.allowedStatuses.includes('confirmed') && (
        <Button
          className={actionStyle('quiet')}
          onPress={() => change.mutate({ booking: current, status: 'confirmed', isUndo: true })}
        >
          <Trans>Expect again</Trans>
        </Button>
      )}
    </div>
  )
}

/** This day, or the next one that is open. */
const openDay = (date: string, { closedWeekdays }: Pick<Rules, 'closedWeekdays'>): string =>
  closedWeekdays.includes(weekdayNumber(date)) ? openDay(addDays(date, 1), { closedWeekdays }) : date

const weekdayOf = (date: string, locale: string) =>
  new Intl.DateTimeFormat(locale, { weekday: 'long', timeZone: 'UTC' }).format(
    new Date(`${date}T00:00:00Z`),
  )

function TableOption({ id, children }: { id: number | string; children: string }) {
  return (
    <ListBoxItem
      id={id}
      textValue={children}
      className="flex min-h-11 cursor-pointer items-center justify-between rounded-lg px-3 tabular-nums outline-none data-focused:bg-lime/12"
    >
      {({ isSelected }) => (
        <>
          {children}
          {isSelected && <Icon name="check" />}
        </>
      )}
    </ListBoxItem>
  )
}

/** Asks before a half-written booking is lost. Another view of the same day keeps the form. */
function LeaveQuestion({ isDirty }: { isDirty: () => boolean }) {
  const { status, proceed, reset } = useBlocker({
    shouldBlockFn: ({ current, next }) => {
      const [before, after] = [current.search, next.search] as { form?: string; reserva?: number }[]
      const staysOpen =
        next.pathname === current.pathname &&
        before?.form === after?.form &&
        before?.reserva === after?.reserva
      return !staysOpen && isDirty()
    },
    enableBeforeUnload: isDirty,
    withResolver: true,
  })
  return (
    <ModalOverlay
      isOpen={status === 'blocked'}
      onOpenChange={(isOpen) => {
        if (!isOpen) reset?.()
      }}
      className="fixed inset-0 z-50 grid place-items-center bg-night/85 p-5"
    >
      <Modal className="w-full max-w-sm rounded-2xl border border-lime/20 bg-night p-6">
        <Dialog role="alertdialog" className="flex flex-col gap-5 outline-none">
          <Heading slot="title" className="text-[1.75rem] leading-tight font-[300]">
            <Trans>Leave without saving?</Trans>
          </Heading>
          <p>
            <Trans>What you wrote in this booking will be lost.</Trans>
          </p>
          <div className="flex flex-wrap gap-2">
            <Button autoFocus className={actionStyle()} onPress={() => reset?.()}>
              <Trans>Keep writing</Trans>
            </Button>
            <Button className={actionStyle('quiet')} onPress={() => proceed?.()}>
              <Trans>Leave</Trans>
            </Button>
          </div>
        </Dialog>
      </Modal>
    </ModalOverlay>
  )
}
