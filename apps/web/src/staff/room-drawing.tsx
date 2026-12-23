import { useLingui } from '@lingui/react/macro'
import type { ReactNode } from 'react'
import { door, grill, room, tablePlaces, windows, windowWidth, type TablePlace } from './room'

/** Walls, windows, door and grill in thin lines. Turned by a quarter for upright screens. */
export function RoomDrawing({ turned, children }: { turned?: boolean; children: ReactNode }) {
  const { t } = useLingui()
  const { width, height, wall } = room
  return (
    <svg
      aria-hidden="true"
      viewBox={turned ? `0 0 ${height} ${width}` : `0 0 ${width} ${height}`}
      className="block w-full fill-none stroke-lime/45"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <defs>
        <radialGradient id="candle" r="0.75">
          <stop stopColor="var(--candle)" />
          <stop offset="1" stopColor="var(--candle-edge)" />
        </radialGradient>
      </defs>
      <g transform={turned ? `translate(${height} 0) rotate(90)` : undefined}>
        <Walls />
        <path
          d={`M${wall} ${wall}h${width - 2 * wall}v${height - 2 * wall}h${2 * wall - width}z`}
          className="fill-lime/3 stroke-none"
        />
        {windows.map((x) => (
          <path
            key={x}
            d={`M${x - windowWidth / 2} 1h${windowWidth}M${x - windowWidth / 2} ${wall / 2}h${windowWidth}M${x - windowWidth / 2} ${wall - 1}h${windowWidth}`}
          />
        ))}
        <path
          d={`M${door.x} ${height - wall}v${-door.width}a${door.width} ${door.width} 0 0 1 ${door.width} ${door.width}`}
        />
        <Grill />
        <Place x={grill.x + 68} y={grill.y + 48} turned={turned} anchor="middle">
          {t`Grill`}
        </Place>
        <Place
          x={door.x + door.width + 26}
          y={height - wall - 18}
          turned={turned}
          anchor="start"
        >
          {t`Entrance`}
        </Place>
        {children}
      </g>
    </svg>
  )
}

/** The solid parts of the walls, between the windows and the door. */
function Walls() {
  const { width, height, wall } = room
  const openings = [
    ...windows.map((x) => ({ x: x - windowWidth / 2, y: 0, width: windowWidth })),
    { ...door, y: height - wall },
  ]
  const along = (y: number) => {
    const ends = openings.filter((opening) => opening.y === y)
    const starts = [0, ...ends.map((opening) => opening.x + opening.width)]
    return starts.map((x, i) => ({ x, y, width: (ends[i]?.x ?? width) - x, height: wall }))
  }
  return (
    <g className="fill-carob-soft/50 stroke-none">
      {[
        ...along(0),
        ...along(height - wall),
        { x: 0, y: wall, width: wall, height: height - 2 * wall },
        { x: width - wall, y: wall, width: wall, height: height - 2 * wall },
      ].map((part) => (
        <rect key={`${part.x} ${part.y}`} {...part} />
      ))}
    </g>
  )
}

interface PlaceProps {
  x: number
  y: number
  turned: boolean | undefined
  anchor: 'start' | 'middle'
  children: ReactNode
}

/** The name of a part of the room. It stays upright and readable when the room is turned. */
function Place({ x, y, turned, anchor, children }: PlaceProps) {
  return (
    <text
      x={x}
      y={y}
      textAnchor={anchor}
      fontSize={turned ? 30 : 19}
      transform={turned ? `rotate(-90 ${x} ${y})` : undefined}
      className="fill-lime-dim stroke-none"
    >
      {children}
    </text>
  )
}

function Grill() {
  const { x, y, width, depth } = grill
  const bars = Array.from({ length: 16 }, (_, i) => y + 132 + i * 12)
  return (
    <g>
      <path d={`M${x} ${y}h${width}M${x} ${y}v${depth}h${width}M${x + 22} ${y}v${depth}`} />
      <rect x={x + 38} y={y + 118} width={width - 52} height={212} rx="4" />
      <path d={bars.map((bar) => `M${x + 46} ${bar}h${width - 68}`).join('')} strokeWidth="1" />
    </g>
  )
}

/** A table with guests. */
export const lit = {
  tableClass: 'fill-[url(#candle)] stroke-(--candle-edge)',
  chairClass: 'fill-(--candle-edge) stroke-(--candle-edge)',
}

/** One table with its chairs. The first `guests` chairs are taken. */
export function TableDrawing({
  place,
  guests = 0,
  tableClass = 'fill-night',
  chairClass = '',
}: {
  place: TablePlace
  guests?: number
  tableClass?: string
  chairClass?: string
}) {
  const { x, y, width, depth, round, chairs } = place
  return (
    <g transform={`translate(${x} ${y})`}>
      {chairs.map((chair, i) => (
        <path
          key={i}
          d="M-17 8v-7a9 9 0 0 1 9 -9h16a9 9 0 0 1 9 9v7"
          transform={`translate(${chair.x} ${chair.y}) rotate(${chair.turn})`}
          className={i < guests ? chairClass : ''}
        />
      ))}
      {round ? (
        <circle r={width / 2} className={tableClass} />
      ) : (
        <rect x={-width / 2} y={-depth / 2} width={width} height={depth} rx="10" className={tableClass} />
      )}
    </g>
  )
}

export function EmptyRoom({ turned }: { turned?: boolean }) {
  return (
    <RoomDrawing turned={turned}>
      <EmptyTables />
    </RoomDrawing>
  )
}

const EmptyTables = () =>
  Object.entries(tablePlaces).map(([id, place]) => <TableDrawing key={id} place={place} />)

/** Guests by table, on an evening like any other. */
const evening = Object.entries({ 9: 3, 2: 2, 13: 5, 4: 2, 7: 4 })

/** The room as a quiet picture. Its tables light up one after the other. */
export function EveningRoom() {
  return (
    <RoomDrawing>
      <EmptyTables />
      {evening.map(([id, guests], i) => {
        const place = tablePlaces[Number(id)]
        return (
          place && (
            <g
              key={id}
              className="motion-safe:animate-appear"
              style={{ animationDelay: `${500 + i * 450}ms` }}
            >
              <TableDrawing place={place} guests={guests} {...lit} />
            </g>
          )
        )
      })}
    </RoomDrawing>
  )
}
