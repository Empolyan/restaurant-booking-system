import { Fragment, type CSSProperties } from 'react'
import { Diamond, Flower, Rosette, Star } from './motifs'

const width = 2880
const height = 300
const middle = width / 2
const bandTop = 190
const panel = 180
const crest = 270

const motifs = [Diamond, Flower, Star]
/** Panels to each side of the crest, from the inside out. */
const panels = Array.from({ length: Math.ceil((middle - crest) / panel) }, (_, i) => i)

const crestPath = [
  `M${middle - crest} ${bandTop}`,
  `V158 H${middle - 190}`,
  `Q${middle - 190} 118 ${middle - 112} 118`,
  `A112 112 0 0 1 ${middle + 112} 118`,
  `Q${middle + 190} 118 ${middle + 190} 158`,
  `H${middle + crest} V${bandTop}`,
].join(' ')

const themes = {
  light: {
    '--wall': 'var(--color-lime)',
    '--trim': 'var(--color-indigo)',
    '--edge': 'var(--color-ochre)',
    '--accent': 'var(--color-ochre)',
    '--leaf': 'var(--color-fig)',
  },
  dark: {
    '--wall': 'var(--color-carob)',
    '--trim': 'var(--color-ochre)',
    '--edge': 'var(--color-ochre)',
    '--accent': 'var(--color-lime)',
    '--leaf': 'var(--color-ochre-soft)',
  },
} as Record<string, CSSProperties>

/** A platibanda: the decorated parapet that hides the roof of an Algarve house. */
export function Roofline({ theme, animated = false }: { theme: 'light' | 'dark'; animated?: boolean }) {
  const paint = (step: number) =>
    animated
      ? { className: 'motion-safe:animate-paint', style: { animationDelay: `${150 + step * 90}ms` } }
      : {}

  return (
    <div aria-hidden="true" style={themes[theme]} className="relative -mb-px h-44 overflow-hidden lg:h-60">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="absolute bottom-0 left-1/2 h-full w-auto max-w-none -translate-x-1/2"
      >
        <path d={crestPath} fill="var(--wall)" stroke="var(--edge)" strokeWidth="9" />
        <rect y={bandTop - 2} width={width} height={height - bandTop + 2} fill="var(--wall)" />
        <rect y={bandTop - 5} width={middle - crest + 4} height="9" fill="var(--edge)" />
        <rect x={middle + crest - 4} y={bandTop - 5} width={middle - crest + 4} height="9" fill="var(--edge)" />
        <rect y={height - 8} width={width} height="4" fill="var(--edge)" />

        <g transform={`translate(${middle} 124)`}>
          <g {...paint(0)}>
            <Rosette />
          </g>
        </g>
        {[-1, 1].map((side) => (
          <g key={side} transform={`translate(${middle + side * 175} 236)`}>
            <g {...paint(1)}>
              <Flower />
            </g>
          </g>
        ))}
        {panels.map((i) =>
          [-1, 1].map((side) => {
            const Motif = motifs[i % motifs.length] ?? Diamond
            const pillar = middle + side * (crest + i * panel)
            return (
              <Fragment key={`${i}${side}`}>
                <rect x={pillar - 8} y={bandTop - 26} width="16" height={height - bandTop + 26} fill="var(--edge)" />
                <path
                  d={`M${pillar} ${bandTop - 62} l18 18 l-18 18 l-18 -18 Z`}
                  fill="var(--edge)"
                />
                <g transform={`translate(${pillar + (side * panel) / 2} 242)`}>
                  <g {...paint(i + 2)}>
                    <Motif />
                  </g>
                </g>
              </Fragment>
            )
          }),
        )}
      </svg>
    </div>
  )
}

/** A row of teeth, as on the lower edge of a parapet. It joins two colours. */
export function Teeth({ className }: { className: string }) {
  return (
    <svg aria-hidden="true" className={`block h-5 w-full ${className}`}>
      <pattern id="teeth" width="40" height="20" patternUnits="userSpaceOnUse">
        <path d="M0 0 H40 L20 20 Z" fill="currentColor" />
      </pattern>
      <rect width="100%" height="20" fill="url(#teeth)" />
    </svg>
  )
}
