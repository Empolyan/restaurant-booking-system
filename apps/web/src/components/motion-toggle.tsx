import { useLingui } from '@lingui/react/macro'
import { ToggleButton } from 'react-aria-components'
import { setMotionPaused, useMedia, useMotionPaused } from '../lib/motion'

/** Stops the fire and the candle. Visitors who prefer less motion never see them move. */
export function MotionToggle({ className }: { className: string }) {
  const { t } = useLingui()
  const paused = useMotionPaused()
  const still = useMedia('(prefers-reduced-motion: reduce)')
  if (still) return null

  return (
    <ToggleButton
      isSelected={paused}
      onChange={setMotionPaused}
      aria-label={t`Stop the movement`}
      className={`grid size-11 cursor-pointer place-items-center rounded-full text-lime-dim transition-colors duration-200 hover:text-lime ${className}`}
    >
      <svg aria-hidden="true" viewBox="0 0 20 20" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        {paused ? <path d="M6.5 4.5v11l9-5.5z" /> : <path d="M7 4.5v11M13 4.5v11" />}
      </svg>
    </ToggleButton>
  )
}
