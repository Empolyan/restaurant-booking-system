/** One of several choices, for radio buttons and checkboxes. */
export const chipStyle =
  'grid min-h-11 cursor-pointer place-items-center rounded-full border border-lime/45 px-4 tabular-nums ' +
  'transition-[background-color,border-color,color] duration-200 data-hovered:border-lime ' +
  'data-selected:border-lime data-selected:bg-lime data-selected:text-carob ' +
  'data-focus-visible:outline-2 data-focus-visible:outline-offset-4 data-focus-visible:outline-ochre ' +
  'data-disabled:cursor-default'

/** Four times in a row, or fewer where they would get too narrow for the words inside. */
export const timesGrid =
  'grid max-w-md grid-cols-[repeat(auto-fill,minmax(max(3.75rem,21%),1fr))] gap-2.5'
