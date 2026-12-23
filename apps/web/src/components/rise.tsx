import type { CSSProperties, ReactNode } from 'react'

interface RiseProps {
  order: number
  behind?: boolean
  className?: string
  children: ReactNode
}

/**
 * Words that leave quickly and come calmly, one after the other. `order` says when.
 * With `behind` they rise from behind an edge instead of only fading in.
 */
export function Rise({ order, behind, className = '', children }: RiseProps) {
  return (
    // The edge leaves room for accents and for letters such as g and j. Parents are flex
    // columns, where the negative margins do not collapse.
    <div className={behind ? `-my-[0.3em] overflow-clip py-[0.3em] ${className}` : className}>
      <div
        style={{ '--delay': `${620 + order * 110 - order ** 2 * 10}ms` } as CSSProperties}
        className={`transition-[translate,opacity] duration-300 ease-out group-data-[state=now]/scene:delay-(--delay) group-data-[state=now]/scene:duration-1100 group-data-[state=now]/scene:ease-calm group-data-[state=next]/scene:opacity-0 group-data-[state=past]/scene:opacity-0 ${
          behind
            ? 'group-data-[state=next]/scene:translate-y-[70%] group-data-[state=past]/scene:-translate-y-[35%]'
            : 'group-data-[state=next]/scene:translate-y-6 group-data-[state=past]/scene:-translate-y-4'
        }`}
      >
        {children}
      </div>
    </div>
  )
}
