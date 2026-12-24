import { Trans, useLingui } from '@lingui/react/macro'
import { parseDate } from '@internationalized/date'
import { Link } from '@tanstack/react-router'
import { useState, type ReactNode } from 'react'
import { Button, Dialog, DialogTrigger, Popover } from 'react-aria-components'
import { intlLocale } from '../i18n'
import type { Day } from './api'
import { Calendar } from './calendar'
import { Icon } from './icon'
import { PanelLink, dashboardRoute } from './navigation'
import { actionStyle, plainStyle, roundStyle } from './style'
import { addDays, formatDate, formatTime, type Clock } from './time'
import { useWords } from './words'

interface DayHeaderProps {
  date: string
  clock: Clock
  day: Day | undefined
  /** When the shown data arrived, if the last attempt to renew it failed or none is made. */
  updatedAt: number | undefined
  isPaused: boolean
}

export function DayHeader({ date, clock, day, updatedAt, isPaused }: DayHeaderProps) {
  const { t, i18n } = useLingui()
  const title = formatDate(date, intlLocale(i18n.locale), clock.date.slice(0, 4))
  const isToday = date === clock.date

  return (
    <header className="flex flex-col gap-1 pt-2 pb-3 sm:pt-5 sm:pb-5 xl:pt-4 xl:pb-4">
      <title>{t`${title} · Vagar`}</title>
      <div className="flex flex-wrap items-center gap-x-5">
        <div className="-mx-3 flex items-center gap-x-1 max-sm:basis-[calc(100%+1.5rem)]">
          <DayLink date={addDays(date, -1)} clock={clock} className={roundStyle} label={t`Previous day`}>
            <Icon name="back" />
          </DayLink>
          <h1 className="max-sm:mx-auto">
            <DayPicker date={date} clock={clock} title={title} />
          </h1>
          <DayLink date={addDays(date, 1)} clock={clock} className={roundStyle} label={t`Next day`}>
            <Icon name="forward" />
          </DayLink>
        </div>
        <Totals day={day} updatedAt={updatedAt} isPaused={isPaused} />
        {!isToday && (
          <DayLink date={clock.date} clock={clock} className={plainStyle}>
            <Trans>Back to today</Trans>
          </DayLink>
        )}
        <PanelLink panel={{ form: 'nova' }} className={`${actionStyle()} ml-auto max-sm:hidden`}>
          <Trans>New booking</Trans>
        </PanelLink>
      </div>
    </header>
  )
}

interface DayLinkProps {
  date: string
  clock: Clock
  className: string
  label?: string
  children: ReactNode
}

/** Leads to another day in the same view. Today has no date in the address. */
function DayLink({ date, clock, className, label, children }: DayLinkProps) {
  return (
    <Link
      to="/painel"
      search={({ vista }) => ({ vista, dia: date === clock.date ? undefined : date })}
      resetScroll={false}
      aria-label={label}
      className={className}
    >
      {children}
    </Link>
  )
}

function DayPicker({ date, clock, title }: { date: string; clock: Clock; title: string }) {
  const { t } = useLingui()
  const navigate = dashboardRoute.useNavigate()
  const [isOpen, setOpen] = useState(false)
  return (
    <DialogTrigger isOpen={isOpen} onOpenChange={setOpen}>
      <Button
        aria-label={t`${title}, choose another day`}
        className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg font-display text-2xl leading-tight font-[300] tracking-[-0.02em] transition-colors sm:text-[2rem] xl:text-[2.5rem]"
      >
        <span className="first-letter:uppercase">{title}</span>
        <Icon name="down" className="size-4 text-lime-dim sm:mt-2 sm:size-5" />
      </Button>
      <Popover className="rounded-2xl border border-lime/20 bg-night p-4 shadow-2xl shadow-black">
        <Dialog aria-label={t`Choose a day`} className="outline-none">
          <Calendar
            autoFocus
            value={parseDate(date)}
            onChange={(day) => {
              const dia = day.toString()
              setOpen(false)
              void navigate({
                search: ({ vista }) => ({ vista, dia: dia === clock.date ? undefined : dia }),
                resetScroll: false,
              })
            }}
          />
        </Dialog>
      </Popover>
    </DialogTrigger>
  )
}

/** Next to the date where there is room, and below it elsewhere. */
const totalsStyle =
  'flex-1 text-lime-dim tabular-nums max-sm:min-h-11 max-sm:content-center max-sm:text-[0.9375rem] ' +
  'sm:max-xl:order-last sm:max-xl:min-h-7 sm:max-xl:basis-full xl:ml-3 xl:flex-none'

/** How the day stands, in one line, or since when nobody knows. It keeps its height. */
function Totals({ day, updatedAt, isPaused }: Pick<DayHeaderProps, 'day' | 'updatedAt' | 'isPaused'>) {
  const words = useWords()
  const { t, i18n } = useLingui()
  if (!day) return <p className={totalsStyle} />
  if (updatedAt !== undefined) {
    const time = formatTime(updatedAt, intlLocale(i18n.locale))
    return (
      <p
        role="status"
        className={`${totalsStyle} font-medium ${isPaused ? '!text-ochre' : '!text-danger'}`}
      >
        {isPaused
          ? t`Paused. This is how the day stood at ${time}.`
          : t`No connection. This is how the day stood at ${time}.`}
      </p>
    )
  }
  const { bookings, guests, tables, occupiedNow } = day.totals
  if (bookings === 0) {
    return <p className={totalsStyle}>{day.closed ? t`Closed` : t`No bookings yet`}</p>
  }
  return (
    <p className={totalsStyle}>
      {words.bookings(bookings)}, {words.people(guests)}
      <span className="max-sm:hidden">, {words.tables(tables)}</span>
      {occupiedNow !== null && (
        <>
          . <span className="text-lime">{words.takenNow(occupiedNow)}</span>
        </>
      )}
    </p>
  )
}
