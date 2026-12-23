/** The dining room from above, in centimetres. Everything on the floor plan is placed here. */
export const room = { width: 1240, height: 824, wall: 14 }

interface Place {
  x: number
  y: number
}

export interface TablePlace extends Place {
  /** The middle of the table is at `x` and `y`. */
  width: number
  depth: number
  round?: boolean
  chairs: Chair[]
}

/** A chair, from the middle of its table. `turn` is 0 when its back points up. */
interface Chair extends Place {
  turn: number
}

const chairGap = 19

/** Chairs along the two long sides. */
function alongSides(width: number, depth: number, each: number): Chair[] {
  const step = width / each
  return Array.from({ length: each }, (_, i) => (i + 0.5) * step - width / 2).flatMap((x) => [
    { x, y: -depth / 2 - chairGap, turn: 0 },
    { x, y: depth / 2 + chairGap, turn: 180 },
  ])
}

const forTwo = (x: number): TablePlace => ({
  x,
  y: 122,
  width: 108,
  depth: 108,
  chairs: [
    { x: -54 - chairGap, y: 0, turn: -90 },
    { x: 54 + chairGap, y: 0, turn: 90 },
  ],
})

const forFour = (x: number, y: number): TablePlace => ({
  x,
  y,
  width: 124,
  depth: 124,
  round: true,
  chairs: [45, 225, 135, 315].map((turn) => {
    const angle = (turn * Math.PI) / 180
    const reach = 62 + chairGap
    return { x: Math.sin(angle) * reach, y: -Math.cos(angle) * reach, turn }
  }),
})

const long = (x: number, y: number, width: number, seats: number): TablePlace => ({
  x,
  y,
  width,
  depth: 100,
  chairs: alongSides(width, 100, seats / 2),
})

/** By table number: pairs at the windows, round tables in the middle, long ones by the grill. */
export const tablePlaces: Record<number, TablePlace> = {
  1: forTwo(118),
  2: forTwo(319),
  3: forTwo(520),
  4: forTwo(721),
  5: forTwo(922),
  6: forTwo(1123),
  7: forFour(150, 342),
  8: forFour(392, 342),
  9: forFour(634, 342),
  10: forFour(271, 532),
  11: forFour(513, 532),
  12: long(912, 342, 204, 6),
  13: long(800, 532, 204, 6),
  14: long(600, 718, 272, 8),
}

export const windows = [1, 2, 3, 4, 5, 6].map((id) => tablePlaces[id]?.x ?? 0)
export const windowWidth = 124
/** An opening in the lower wall. The door swings in from its left side. */
export const door = { x: 96, width: 112 }
export const grill = { x: 1110, y: 262, width: 116, depth: 430 }
