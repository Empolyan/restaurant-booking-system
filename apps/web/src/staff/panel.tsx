import { Trans, useLingui } from '@lingui/react/macro'
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Button } from 'react-aria-components'
import type { Rules } from '../lib/restaurant'
import type { Booking } from './api'
import type { Shown } from './day-screen'
import { BookingDetails } from './booking-details'
import { BookingForm } from './booking-form'
import { Icon } from './icon'
import { dashboardRoute, usePanel } from './navigation'
import { isActive } from './service'
import { roundStyle } from './style'
import { TableDetails } from './table-details'

interface PanelProps {
  date: string
  rules: Rules | undefined
  shown: Shown | undefined
}

/**
 * What someone opened: a column at the side on wide screens, a sheet over the
 * side on smaller ones and the whole screen on phones. It is one element for
 * all of them, so that a form keeps its text when a tablet is turned.
 */
export function Panel({ date, rules, shown }: PanelProps) {
  const { reserva, mesa, form } = dashboardRoute.useSearch()
  const { close } = usePanel()
  const box = useFocusInside(`${reserva} ${mesa} ${form}`)

  return (
    <aside
      ref={box}
      tabIndex={-1}
      aria-labelledby="panel-title"
      onKeyDown={(event) => {
        if (event.key === 'Escape' && !event.defaultPrevented) close()
      }}
      className="z-30 overflow-y-auto overscroll-contain bg-night [@media(min-height:28rem)]:has-[form]:scroll-pb-56 outline-none max-xl:fixed max-xl:inset-y-0 max-xl:right-0 max-xl:w-full max-xl:px-5 max-xl:pt-4 sm:max-xl:w-[27rem] sm:max-xl:border-l sm:max-xl:border-lime/20 sm:max-xl:px-7 sm:max-xl:pt-6 xl:sticky xl:top-6 xl:col-start-2 xl:row-start-1 xl:-mx-3 xl:max-h-[calc(100dvh-9.5rem)] xl:self-start xl:px-3"
    >
      {form === 'nova' && rules && <BookingForm date={date} rules={rules} />}
      {form === 'mudar' && <ChangeForm key={reserva} rules={rules} shown={shown} />}
      {form === undefined && shown && <Content shown={shown} />}
    </aside>
  )
}

/** Once open, the form stays, even if a colleague cancels or moves its booking meanwhile. */
function ChangeForm({ rules, shown }: Pick<PanelProps, 'rules' | 'shown'>) {
  const { reserva } = dashboardRoute.useSearch()
  const [opened, setOpened] = useState<Booking>()
  const found = shown?.day.bookings.find(({ id }) => id === reserva)
  if (!opened && found && isActive(found)) setOpened(found)

  if (opened && rules) return <BookingForm date={opened.date} rules={rules} booking={opened} />
  return shown && <Content shown={shown} />
}

function Content({ shown }: { shown: Shown }) {
  const { reserva, mesa } = dashboardRoute.useSearch()
  const booking = shown.day.bookings.find(({ id }) => id === reserva)
  if (booking) return <BookingDetails key={booking.id} booking={booking} shown={shown} />

  const table = reserva === undefined && shown.day.tables.find(({ id }) => id === mesa)
  if (table) return <TableDetails table={table} shown={shown} />

  return (
    <PanelFrame title={<Trans>Nothing here</Trans>}>
      <p>
        <Trans>This booking is not on this day. It may have moved to another date.</Trans>
      </p>
    </PanelFrame>
  )
}

export function PanelFrame({ title, children }: { title: ReactNode; children: ReactNode }) {
  const { t } = useLingui()
  const { close } = usePanel()
  return (
    <div className="flex flex-col gap-6 pb-10 has-[form]:pb-0">
      <div className="flex items-start justify-between gap-3">
        <h2
          id="panel-title"
          className="pt-1 text-[2rem] leading-[1.1] font-[300] tracking-[-0.02em] [overflow-wrap:anywhere]"
        >
          {title}
        </h2>
        <Button onPress={close} aria-label={t`Close`} className={`-mr-3 ${roundStyle}`}>
          <Icon name="close" />
        </Button>
      </div>
      {children}
    </div>
  )
}

/** Takes the focus when the content changes, and in the end gives it back to what opened it. */
function useFocusInside(content: string) {
  const box = useRef<HTMLElement>(null)
  const opener = useRef<Element>(null)

  // Before a form in the panel takes the focus for its first field.
  useLayoutEffect(() => {
    const active = document.activeElement
    // When a form is done its focus is nowhere, and the first opener still counts.
    if (active !== document.body && !box.current?.contains(active)) opener.current = active
  }, [content])

  useEffect(() => {
    if (!box.current?.contains(document.activeElement)) box.current?.focus({ preventScroll: true })
  }, [content])

  useEffect(
    () => () => {
      // A booking that changed may stand elsewhere now, and its old row is gone.
      const target = opener.current?.isConnected ? opener.current : document.querySelector('main')
      if (target instanceof HTMLElement) target.focus({ preventScroll: true })
    },
    [],
  )
  return box
}
