import { buttonStyle } from '../components/button'

/** The buttons of the site, a little smaller: here many things share one screen. */
export const actionStyle = (variant?: Parameters<typeof buttonStyle>[0]) =>
  `${buttonStyle(variant)} !min-h-11 !px-5`

/** Buttons and links that are only words or an icon. */
export const plainStyle =
  'inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg text-lime-dim transition-colors hover:text-lime'

export const roundStyle = `${plainStyle} min-w-11 justify-center`
