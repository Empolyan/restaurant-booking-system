/** One look for buttons and for links that act like buttons. */
const base =
  'inline-flex min-h-13 cursor-pointer items-center justify-center rounded-full px-7 font-medium whitespace-nowrap ' +
  'transition-[background-color,color,transform] duration-200 ease-out active:scale-[0.97] ' +
  'disabled:cursor-not-allowed disabled:opacity-50 data-pending:cursor-progress data-pending:opacity-70 motion-reduce:active:scale-100'

const variants = {
  primary: 'bg-ochre text-carob hover:bg-ochre-soft',
  quiet: 'border border-lime/45 text-lime hover:border-lime hover:bg-lime hover:text-carob',
}

export const buttonStyle = (variant: keyof typeof variants = 'primary') =>
  `${base} ${variants[variant]}`
