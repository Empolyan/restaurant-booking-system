/** How one composition of a photo is shown. All positions go from 0 to 1. */
export interface Frame {
  /** Which part stays in view when the screen cuts the photo. */
  x: number
  y: number
  /** The point the camera slowly moves towards. */
  focus: [number, number]
  /** Where a candle burns in the photo. */
  candle?: [number, number]
}

export interface Scene {
  /** The files are `<photo>-wide-<width>.webp` and `<photo>-tall-<width>.webp`. */
  photo: string
  wide: Frame
  /** Upright screens get their own composition, with room for the words below. */
  tall: Frame
  /** Set when `<photo>-embers-<shape>.webp` marks where the photo glows. */
  embers?: boolean
}

export const grill: Scene = {
  photo: 'grill',
  embers: true,
  wide: { x: 0.5, y: 0.5, focus: [0.82, 0.4] },
  tall: { x: 0.5, y: 0, focus: [0.5, 0.35] },
}

export const coals: Scene = {
  photo: 'coals',
  embers: true,
  wide: { x: 0, y: 0.5, focus: [0.2, 0.5] },
  tall: { x: 0.5, y: 1, focus: [0.5, 0.8] },
}

const plate = (photo: string, x: number, focus: [number, number]): Scene => ({
  photo,
  wide: { x, y: 0.5, focus },
  tall: { x: 0.5, y: 0, focus: [0.5, 0.35] },
})

export const clams = plate('clams', 0, [0.25, 0.5])
export const prawns = plate('prawns', 1, [0.7, 0.45])
export const pot = plate('pot', 0, [0.25, 0.55])
export const figs = plate('figs', 0.5, [0.65, 0.5])
export const bread = plate('bread', 1, [0.65, 0.6])

export const room: Scene = {
  photo: 'room',
  wide: { x: 0.42, y: 0.5, focus: [0.41, 0.54], candle: [0.406, 0.535] },
  tall: { x: 0.5, y: 0.2, focus: [0.5, 0.47], candle: [0.5, 0.468] },
}

/** The same scene cut around other points, for parts of the screen of another shape. */
export const cutAt = (scene: Scene, x: number, y = scene.tall.y): Scene => ({
  ...scene,
  wide: { ...scene.wide, x },
  tall: { ...scene.tall, y },
})
