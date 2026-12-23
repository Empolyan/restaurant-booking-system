import { Trans, useLingui } from '@lingui/react/macro'
import { useRef, useState } from 'react'
import { Button, Input, Label, TextField } from 'react-aria-components'
import { intlLocale } from '../i18n'
import type { Booking } from '../lib/booking'
import { localParts, longDay } from '../lib/dates'
import { calendarFile } from '../lib/ics'
import { contact, type Rules } from '../lib/restaurant'
import { buttonStyle } from './button'

interface Props {
  booking: Booking
  rules: Rules
}

/** What was booked, in words that can be read out on the phone. */
export function BookingDetails({ booking, rules }: Props) {
  const { t, i18n } = useLingui()
  const day = longDay(booking.date, intlLocale(i18n.locale))
  const until = localParts(booking.endsAt, rules.timezone).time
  const { partySize, time } = booking
  const rows = [
    { name: t`Code`, value: booking.code, large: true },
    { name: t`Name`, value: booking.name },
    { name: t`Contact`, value: `${booking.email}\n${booking.phone}` },
    ...(booking.notes ? [{ name: t`You asked for`, value: booking.notes }] : []),
  ]
  return (
    <>
      <p className="mt-6 text-lead text-balance first-letter:uppercase">
        <Trans>
          {day}, from {time} to {until}, for {partySize}.
        </Trans>
      </p>
      <dl className="mt-9 grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-8 gap-y-3">
        {rows.map(({ name, value, large }) => (
          <div key={name} className="contents">
            <dt className={`text-lime-dim ${large ? 'max-sm:col-span-2' : ''}`}>{name}</dt>
            <dd
              className={
                large
                  ? 'font-display text-4xl font-[300] lining-nums max-sm:col-span-2 max-sm:-mt-3 max-sm:mb-2 sm:tracking-[0.04em]'
                  : 'break-words whitespace-pre-line'
              }
            >
              {value}
            </dd>
          </div>
        ))}
      </dl>
    </>
  )
}

/** Without the private link, because calendars are often shared with others. */
export function CalendarButton({ booking, quiet }: { booking: Booking; quiet?: boolean }) {
  const { t } = useLingui()
  const { code, partySize, startsAt, endsAt } = booking
  const save = () => {
    const file = calendarFile({
      id: code,
      startsAt,
      endsAt,
      title: t`Vagar, a table for ${partySize}`,
      place: `Vagar, ${contact.street}, Algarve, Portugal`,
      text: t`Code ${code}. If something comes up: ${contact.phone}.`,
    })
    const url = URL.createObjectURL(new Blob([file], { type: 'text/calendar;charset=utf-8' }))
    Object.assign(document.createElement('a'), { href: url, download: `vagar-${code}.ics` }).click()
    // Some browsers read the file only after the click.
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
  }
  return (
    <Button className={buttonStyle(quiet ? 'quiet' : 'primary')} onPress={save}>
      <Trans>Add to calendar</Trans>
    </Button>
  )
}

/** The link of this very page, the only way back to the booking. */
export function PrivateLink() {
  const { t } = useLingui()
  const input = useRef<HTMLInputElement>(null)
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(location.href)
      setCopied(true)
    } catch {
      // Without permission the visitor can still copy it by hand.
      input.current?.focus()
      input.current?.select()
    }
  }
  return (
    <section className="mt-16">
      <h2 className="text-3xl font-[300]">
        <Trans>Keep this link</Trans>
      </h2>
      <p className="mt-4 max-w-[52ch]">
        <Trans>
          It is the only way back to your booking. Anyone who has it can change or cancel, so do not
          share it.
        </Trans>
      </p>
      <div className="mt-6 flex max-w-xl flex-wrap gap-3">
        <TextField isReadOnly value={location.href} className="min-w-0 flex-1 basis-56">
          <Label className="sr-only">{t`Private link`}</Label>
          <Input
            ref={input}
            className="min-h-13 w-full rounded-lg border border-lime/45 bg-lime/5 px-4 text-ellipsis text-lime-dim"
          />
        </TextField>
        <Button className={buttonStyle('quiet')} onPress={copy}>
          {copied ? <Trans>Copied</Trans> : <Trans>Copy the link</Trans>}
        </Button>
      </div>
      <p role="status" className="sr-only">
        {copied && t`The link was copied.`}
      </p>
    </section>
  )
}

/** The email a real restaurant would send. This one sends none. */
export function EmailPreview({ booking, rules }: Props) {
  const { i18n } = useLingui()
  const day = longDay(booking.date, intlLocale(i18n.locale))
  const deadline = localParts(booking.changeDeadline, rules.timezone)
  const lastDay = longDay(deadline.date, intlLocale(i18n.locale))
  const { name, email, code, partySize, time } = booking
  return (
    <section className="mt-16">
      <h2 className="text-3xl font-[300]">
        <Trans>The email you would get</Trans>
      </h2>
      <p className="mt-4 max-w-[52ch]">
        <Trans>This is a demonstration, so nothing is sent. It would look like this:</Trans>
      </p>
      <div className="mt-6 max-w-xl rounded-lg bg-lime/8 p-6 break-words sm:p-8">
        <p className="text-[0.9375rem] text-lime-dim">
          <Trans>From {contact.email}</Trans>
          <br />
          <Trans>To {email}</Trans>
        </p>
        <p className="mt-4 text-lead">
          <Trans>
            Your table for {partySize}, {day}, {time}
          </Trans>
        </p>
        <div className="mt-4 flex flex-col gap-3">
          <p>
            <Trans>Hello, {name}.</Trans>
          </p>
          <p>
            <Trans>
              Your table is booked. If you call us, the code is <strong>{code}</strong>.
            </Trans>
          </p>
          <p>
            <Trans>
              Plans change. Until {lastDay}, {deadline.time}, you can{' '}
              <span className="underline underline-offset-4">change or cancel the booking</span>.
            </Trans>
          </p>
          <p>
            <Trans>See you soon,</Trans>
            <br />
            Vagar
          </p>
        </div>
      </div>
    </section>
  )
}
