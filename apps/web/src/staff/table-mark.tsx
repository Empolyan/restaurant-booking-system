import { useLingui } from '@lingui/react/macro'
import { tablePlaces } from './room'
import type { Situation } from './service'

/** The colours of a table on the floor plan, in every list and on the timeline too. */
export const situationLook: Record<Situation, string> = {
  confirmed: 'border-lime/70 bg-carob',
  late: 'border-ochre bg-carob text-ochre ring-1 ring-ochre',
  seated: 'border-(--candle-edge) bg-(--candle) text-carob',
  over: 'border-ochre bg-ochre text-carob',
  completed: 'border-lime/30 text-lime-dim',
  cancelled: 'border-dashed border-lime/30 text-lime-dim',
  no_show: 'border-dashed border-lime/30 text-lime-dim',
}

/** The number of a table, in the shape that it has in the room. */
export function TableMark({ table, situation }: { table: number; situation: Situation }) {
  const { t } = useLingui()
  return (
    <span
      className={`grid size-9 place-items-center self-start border text-[0.9375rem] font-semibold tabular-nums ${
        tablePlaces[table]?.round ? 'rounded-full' : 'rounded-md'
      } ${situationLook[situation]}`}
    >
      <span aria-hidden="true">{table}</span>
      <span className="sr-only">{t`Table ${table}`}</span>
    </span>
  )
}
