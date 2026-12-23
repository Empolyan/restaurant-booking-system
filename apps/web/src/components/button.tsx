/** One look for buttons and for links that act like buttons. */
const base =
  'inline-flex min-h-12 cursor-pointer items-center justify-center px-4 py-2.5 font-semibold whitespace-nowrap sm:px-6 transition-colors ' +
  'disabled:cursor-not-allowed disabled:opacity-50'

const variants = {
  primary: 'bg-indigo text-lime hover:bg-indigo-deep',
  accent: 'bg-ochre text-carob hover:bg-ochre-soft',
  outline: 'border-2 border-current hover:bg-carob hover:text-lime',
}

export const buttonStyle = (variant: keyof typeof variants = 'primary') =>
  `${base} ${variants[variant]}`
