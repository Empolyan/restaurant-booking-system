import { Trans, useLingui } from '@lingui/react/macro'
import {
  keepPreviousData,
  useIsMutating,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
  type Ref,
  type RefObject,
} from 'react'
import { Button, Form, RadioButton, RadioField, RadioGroup } from 'react-aria-components'
import { intlLocale } from '../i18n'
import {
  availabilityQuery,
  durationFor,
  isAnswerLost,
  Problem,
  type Availability,
  type Slot,
} from '../lib/booking'
import { wrongFields, type ContactField } from '../lib/contact'
import { addMinutes, localParts, longDay } from '../lib/dates'
import { keepOnOffer, openPart, type Draft, type LostWish, type Wish } from '../lib/draft'
import { goTo } from '../lib/focus'
import { contact, type Rules } from '../lib/restaurant'
import { buttonStyle } from './button'
import { chipStyle } from './chip'
import { DayPicker } from './day-picker'
import { useProblemText } from './problem'
import { TextField } from './text-field'
import { TimePicker } from './time-picker'

interface Props {
  rules: Rules
  draft: Draft
  onChange: (draft: Draft) => void
  /** Sends the booking. When it fails, everything stays as it is. */
  send: (wish: Wish) => Promise<unknown>
  action: string
  pendingAction: string
  /** With the token of a booking, that booking does not stand in its own way. */
  token?: string
  /** Beside the button at the end. */
  children?: ReactNode
}

const sending = ['send-booking']

/**
 * People, day, time and contact on one page. What comes next is already there, unlit,
 * and everything can be changed at any moment.
 */
export function BookingForm(props: Props) {
  const { rules, draft, onChange, send, action, pendingAction, token, children } = props
  const { partySize, tooMany, day, time } = draft
  const { t, i18n } = useLingui()
  const problemText = useProblemText()
  const queryClient = useQueryClient()
  const { max } = rules.partySize
  const [tried, setTried] = useState(false)
  const [refused, setRefused] = useState<string[]>([])
  const [lost, setLost] = useState<LostWish>()
  const timeStep = useRef<HTMLElement>(null)
  const contactStep = useRef<HTMLElement>(null)
  const form = useRef<HTMLFormElement>(null)
  const button = useRef<HTMLButtonElement>(null)

  const availability = useQuery({
    ...availabilityQuery(day ?? '', partySize, token),
    enabled: day !== undefined && !tooMany,
    placeholderData: keepPreviousData,
    select: (availability: Availability) => keepOnOffer(availability, lost),
  })
  const slots = (!availability.isPlaceholderData && availability.data?.slots) || []
  const slot = slots.find((slot) => slot.time === time)

  // Someone quick can send before the times of the last choice are there.
  const [waiting, setWaiting] = useState(false)
  const isLoading =
    availability.isFetching && (availability.isPlaceholderData || availability.isPending)
  useEffect(() => {
    if (waiting && !isLoading) form.current?.requestSubmit()
  }, [waiting, isLoading])

  const mutation = useMutation({
    mutationKey: sending,
    mutationFn: ({ wish }: { wish: Wish; slot: Slot }) => send(wish),
    // Without a connection it fails at once, instead of booking a table much later.
    networkMode: 'always',
    onError: (error, { wish: { date, partySize }, slot }) => {
      if (isAnswerLost(error)) setLost({ date, partySize, slot })
      // Then the lost one had not gone through either.
      else if (error instanceof Problem && error.code === 'slot_unavailable') setLost(undefined)
      void queryClient.invalidateQueries({ queryKey: ['availability'] })
      if (error instanceof Problem) setRefused(error.fields)
    },
  })

  const change = (part: Partial<Draft>) => {
    // While it is being sent, the answer still has to show up here.
    if (!mutation.isPending) mutation.reset()
    setWaiting(false)
    onChange({ ...draft, ...part })
  }
  const shownDay = availability.isPlaceholderData ? undefined : availability.data?.date
  const showTimes = useFollow(timeStep, shownDay)
  const showContact = useFollow(contactStep, time && 'contact')

  const wrong = wrongFields(draft)
  const errorOf = (field: ContactField, text: string) =>
    (tried && wrong.has(field)) || refused.includes(field) ? text : undefined

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    // Asked here and not from the last render, so that two quick presses send only once.
    if (queryClient.isMutating({ mutationKey: sending })) return
    setWaiting(isLoading)
    if (isLoading) return
    const times = slots.map(({ time }) => time)
    const open = openPart(draft, max, times)
    // Its explanation is already there.
    if (open === 'people') return
    setTried(true)
    if (open === 'time' || !day || !slot) return goTo('time')
    if (open) {
      const field = event.currentTarget.elements.namedItem(open)
      if (field instanceof HTMLElement) field.focus()
      return
    }
    const { name, email, phone, notes } = draft
    const wish = {
      date: day,
      time: slot.time,
      partySize,
      name: name.trim(),
      email: email.trim(),
      phone: phone.trim(),
      notes: notes.trim() || null,
    }
    mutation.mutate({ wish, slot })
  }

  const fieldProps = (field: ContactField) => ({
    name: field,
    value: draft[field],
    onChange: (value: string) => {
      setRefused((fields) => fields.filter((other) => other !== field))
      change({ [field]: value })
    },
    // The browser would offer real data, and this is a demonstration.
    autoComplete: 'off',
  })

  const leave = slot && addMinutes(slot.startsAt, durationFor(partySize, rules))
  const until = leave && localParts(leave, rules.timezone).time
  const locale = intlLocale(i18n.locale)
  const { error } = mutation
  // Also when it was sent before someone left the page and came back.
  const isSending = useIsMutating({ mutationKey: sending }) > 0 || waiting
  const suggestions = error instanceof Problem ? error.suggestions : []

  return (
    <div className="@container flex flex-col gap-12">
      <Step id="people" title={t`How many are you?`} lit>
        <RadioGroup
          aria-labelledby="people"
          orientation="horizontal"
          value={tooMany ? 'more' : String(partySize)}
          onChange={(value) =>
            change(
              value === 'more' ? { tooMany: true } : { tooMany: false, partySize: Number(value) },
            )
          }
          className="flex flex-wrap gap-2.5"
        >
          {Array.from({ length: max - rules.partySize.min + 1 }, (_, index) => {
            const people = String(rules.partySize.min + index)
            return (
              <RadioField key={people} value={people}>
                <RadioButton className={`${chipStyle} min-w-11 !px-0`}>{people}</RadioButton>
              </RadioField>
            )
          })}
          <RadioField value="more">
            <RadioButton className={chipStyle}>
              <Trans>More</Trans>
            </RadioButton>
          </RadioField>
        </RadioGroup>
        <div role="status">
          {tooMany && (
            <p className="mt-6 max-w-[46ch] text-lead">
              <Trans>
                For more than {max} we set the tables together. Call us on{' '}
                <span className="whitespace-nowrap">{contact.phone}</span> or write to {contact.email}.
              </Trans>
            </p>
          )}
        </div>
      </Step>

      <div
        inert={tooMany}
        className="flex flex-col gap-12 transition-opacity duration-500 inert:opacity-25"
      >
        <div className="grid grid-cols-1 gap-x-12 gap-y-12 @xl:grid-cols-[21.5rem_minmax(0,1fr)]">
          <Step id="day" title={t`Which day?`} lit>
            <DayPicker
              rules={rules}
              day={day}
              labelledBy="day"
              onChange={(day) => {
                showTimes()
                change({ day })
              }}
            />
          </Step>
          <Step id="time" title={t`What time?`} lit={day !== undefined} ref={timeStep}>
            <TimePicker
              rules={rules}
              availability={availability}
              day={day}
              partySize={partySize}
              time={time}
              token={token}
              labelledBy="time"
              onChange={(time) => {
                showContact()
                change({ time })
              }}
              onDayChange={(day) => change({ day })}
            />
          </Step>
        </div>

        <Step
          id="contact"
          title={t`In whose name?`}
          lit={time !== undefined}
          ref={contactStep}
        >
          {time !== undefined && (
            // Only the contact is a form. Enter would otherwise also submit from the choices
            // above, and turn the page of the calendar, whose hidden button comes first.
            <Form
              ref={form}
              onSubmit={submit}
              validationBehavior="aria"
              className="transition-[opacity,translate] duration-700 ease-calm motion-reduce:transition-none starting:translate-y-4 starting:opacity-0"
            >
              <p className="max-w-[52ch]">
                {token ? (
                  <Trans>This is a demonstration. Please do not use real data.</Trans>
                ) : (
                  <Trans>
                    This is a demonstration, so the contact is already filled in with someone who does
                    not exist. Please do not use real data.{' '}
                    <Link
                      to="/privacidade"
                      className="whitespace-nowrap underline decoration-lime-dim/50 underline-offset-4 hover:decoration-lime"
                    >
                      What we keep
                    </Link>
                  </Trans>
                )}
              </p>
              <div className="mt-7 grid gap-x-6 gap-y-5 @lg:grid-cols-2">
                <div className="@lg:col-span-2">
                  <TextField
                    {...fieldProps('name')}
                    label={t`Name`}
                    maxLength={rules.maxLength.name}
                    error={errorOf('name', t`Write a name, so that we know whose table it is.`)}
                  />
                </div>
                <TextField
                  {...fieldProps('email')}
                  label={t`Email`}
                  type="email"
                  maxLength={rules.maxLength.email}
                  error={errorOf('email', t`Check the address, for example ana@example.com.`)}
                />
                <TextField
                  {...fieldProps('phone')}
                  label={t`Phone`}
                  type="tel"
                  error={errorOf('phone', t`Check the number, for example +351 900 000 000.`)}
                />
                <div className="@lg:col-span-2">
                  <TextField
                    {...fieldProps('notes')}
                    label={t`Anything else? (optional)`}
                    hint={t`A high chair, a birthday, a table by the wall.`}
                    multiline
                    maxLength={rules.maxLength.notes}
                    error={errorOf('notes', t`Use only normal text here.`)}
                  />
                </div>
              </div>

              <div role="alert">
                {error && (
                  <div className="mt-8">
                    <p className="max-w-[52ch] text-danger">{problemText(error)}</p>
                    {!token && isAnswerLost(error) && (
                      <p className="mt-2 max-w-[52ch]">
                        <Trans>
                          Even if we did get it, trying again does not book a second table.
                        </Trans>
                      </p>
                    )}
                    {suggestions.length > 0 && (
                      <div className="mt-5">
                        <p className="mb-3">
                          <Trans>Still free on the same day:</Trans>
                        </p>
                        <div className="flex flex-wrap gap-2.5">
                          {suggestions.map(({ time }) => (
                            <Button
                              key={time}
                              className={chipStyle}
                              onPress={() => {
                                change({ time })
                                button.current?.focus()
                              }}
                            >
                              {time}
                            </Button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {day && slot && (
                <p className="mt-8 text-lead text-balance">
                  <Trans>
                    A table for {partySize} on {longDay(day, locale)}, from {slot.time} to {until}.
                  </Trans>
                </p>
              )}
              <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
                <Button
                  ref={button}
                  type="submit"
                  isPending={isSending}
                  className={buttonStyle()}
                >
                  {isSending ? pendingAction : action}
                </Button>
                {children}
              </div>
            </Form>
          )}
        </Step>
      </div>
    </div>
  )
}

interface StepProps {
  id: string
  title: string
  /** Whether it can be answered yet. */
  lit: boolean
  children: ReactNode
  ref?: Ref<HTMLElement>
}

function Step({ id, title, lit, children, ref }: StepProps) {
  return (
    <section ref={ref} className="scroll-my-10">
      <h2
        id={id}
        tabIndex={-1}
        className={`mb-5 text-3xl font-[300] transition-colors duration-700 ${lit ? '' : 'text-carob-soft'}`}
      >
        {title}
      </h2>
      {children}
    </section>
  )
}

/** After a choice, brings the step that follows from it into view. */
function useFollow(step: RefObject<HTMLElement | null>, shown: string | undefined) {
  const wanted = useRef(false)
  useEffect(() => {
    if (!wanted.current || !shown) return
    wanted.current = false
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    step.current?.scrollIntoView({ block: 'nearest', behavior: still ? 'auto' : 'smooth' })
  }, [step, shown])
  return () => {
    wanted.current = true
  }
}
