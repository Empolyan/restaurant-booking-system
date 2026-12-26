import type { ReactNode } from 'react'
import { timesGrid } from './chip'

const line = 'rounded bg-lime/8'
const chip = 'h-11 rounded-full bg-lime/8'
const heading = `mb-5 h-8 w-52 ${line}`

/** The shape of what is on the way, for inside a `status`. It only shows when that takes a moment. */
function Outline({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="animate-appear [animation-delay:250ms]">
      <span className="sr-only">{label}</span>
      {children}
    </div>
  )
}

export function TimesOutline({ label }: { label: string }) {
  return (
    <Outline label={label}>
      <div className={`mb-3 h-5 w-20 ${line}`} />
      <div className={timesGrid}>
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className={chip} />
        ))}
      </div>
    </Outline>
  )
}

/** As big as the form until a day is chosen, so that nothing jumps when it arrives. */
export function FormOutline({ label }: { label: string }) {
  return (
    <Outline label={label}>
      <div className={heading} />
      <div className="flex flex-wrap gap-2.5">
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className={`w-11 ${chip}`} />
        ))}
        <div className={`w-20 ${chip}`} />
      </div>
      <div className={`mt-12 ${heading}`} />
      <div className={`mt-8 h-5 w-36 ${line}`} />
      <div className="mt-10 grid max-w-[21.5rem] grid-cols-7">
        {Array.from({ length: 35 }, (_, i) => (
          <div key={i} className="grid h-12 place-items-center">
            <div className={`h-4 w-5 ${line}`} />
          </div>
        ))}
      </div>
    </Outline>
  )
}

export function BookingOutline({ label }: { label: string }) {
  return (
    <Outline label={label}>
      <div className="flex min-h-[50svh] flex-col gap-6">
        {['w-64', 'w-48', 'w-56', 'w-40'].map((width) => (
          <div key={width} className={`h-6 ${width} ${line}`} />
        ))}
      </div>
    </Outline>
  )
}
