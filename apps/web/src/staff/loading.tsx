import { useLingui } from '@lingui/react/macro'
import { useMedia } from '../lib/motion'
import type { DashboardSearch } from '../routes/painel.index'
import { EmptyRoom } from './room-drawing'

/** The outline of a view while its day is on the way. It only shows when that takes a moment. */
export function Loading({ view }: { view: DashboardSearch['vista'] }) {
  const { t } = useLingui()
  const turned = useMedia('(max-width: 639px)')
  return (
    <div role="status" className="animate-appear [animation-delay:250ms]">
      <span className="sr-only">{t`Loading the day`}</span>
      {view === 'sala' ? (
        <div className="grid gap-x-12 xl:grid-cols-[minmax(0,1fr)_24rem]">
          <div className="mx-auto w-full pt-17 opacity-50 xl:max-w-(--room-width)">
            <EmptyRoom turned={turned} />
          </div>
        </div>
      ) : view === 'linha' ? (
        <div className="pt-13">
          {Array.from({ length: 14 }, (_, i) => (
            <div key={i} className="h-(--row) border-t border-lime/10 last:border-b" />
          ))}
        </div>
      ) : (
        <div className="grid gap-x-12 gap-y-9 md:grid-cols-2 xl:grid-cols-[1fr_1fr_24rem]">
          {Array.from({ length: 3 }, (_, i) => (
            <div key={i} className="flex flex-col gap-6 border-t border-lime/15 pt-6 not-first:max-md:hidden">
              {Array.from({ length: 5 }, (_, row) => (
                <div key={row} className="flex items-center gap-3">
                  <div className="h-4 w-11 rounded bg-lime/8" />
                  <div className="size-9 rounded-md bg-lime/8" />
                  <div className="h-4 w-36 rounded bg-lime/8" />
                </div>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
