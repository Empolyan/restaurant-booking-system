import type { MotionValue } from 'motion/react'
import { useEffect, useRef, useState, type CSSProperties, type Ref } from 'react'
import { isMotionPaused, prefersStill, useMotionPaused } from '../lib/motion'
import { photoFile, photoSrcSet } from '../lib/photos'
import { createProjector, type Projector } from './projector'
import type { Scene } from './scenes'

const upright = '(max-aspect-ratio: 1/1)'

interface ScenePictureProps {
  scene: Scene
  alt: string
  eager?: boolean | undefined
  visible?: boolean
  ref?: Ref<HTMLImageElement>
}

/** A scene as a normal image that fills its box. */
export function ScenePicture({ scene, alt, eager, visible = true, ref }: ScenePictureProps) {
  const { photo, wide, tall } = scene
  return (
    <picture>
      <source media={upright} srcSet={photoSrcSet(`${photo}-tall`)} sizes="max(100vw, 72vh)" />
      <img
        ref={ref}
        srcSet={photoSrcSet(`${photo}-wide`)}
        sizes="max(100vw, 178vh)"
        alt={alt}
        fetchPriority={eager ? 'high' : 'low'}
        style={
          {
            opacity: visible ? 1 : 0,
            '--wide': `${wide.x * 100}% ${wide.y * 100}%`,
            '--tall': `${tall.x * 100}% ${tall.y * 100}%`,
          } as CSSProperties
        }
        className="absolute inset-0 size-full object-cover object-(--wide) transition-opacity duration-1000 ease-in-out upright:object-(--tall)"
      />
    </picture>
  )
}

interface FilmProps {
  scenes: Scene[]
  /** The text alternative of each scene. */
  alts: string[]
  active: number
  /** The scroll position, counted in scenes. */
  position?: MotionValue<number>
  eager?: boolean
}

/**
 * Photographs that move, and change into each other. They are normal images that a
 * canvas draws alive. Without WebGL, or when the visitor prefers less motion, the images
 * show instead and fade into each other.
 */
export function Film({ scenes, alts, active, position, eager }: FilmProps) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const images = useRef<(HTMLImageElement | null)[]>([])
  const projector = useRef<Projector>(undefined)
  const firstActive = useRef(active)
  const paused = useMotionPaused()
  const [state, setState] = useState<'waiting' | 'alive' | 'still'>(() =>
    prefersStill() ? 'still' : 'waiting',
  )

  useEffect(() => {
    const surface = canvas.current
    if (!surface || prefersStill()) return

    let film: Projector
    try {
      film = createProjector(
        surface,
        firstActive.current,
        () => setState('alive'),
        () => {
          projector.current = undefined
          setState('still')
        },
      )
    } catch {
      // Not during the effect, so that React can finish this render first.
      const later = setTimeout(() => setState('still'))
      return () => clearTimeout(later)
    }
    projector.current = film
    film.pause(isMotionPaused())

    const stops = scenes.map((scene, index) => {
      const photo = images.current[index]
      if (!photo) return () => {}
      let latest = 0
      const load = async () => {
        const turn = ++latest
        try {
          await photo.decode()
          // The loaded photo decides, because the browser swaps it when the screen turns.
          const shape = photo.naturalWidth < photo.naturalHeight ? 'tall' : 'wide'
          let embers: HTMLImageElement | undefined
          if (scene.embers) {
            embers = new Image()
            embers.src = photoFile(`${scene.photo}-embers-${shape}`) ?? ''
            await embers.decode()
          }
          // A newer photo arrived in the meantime, or the page is gone.
          if (turn !== latest || projector.current !== film) return
          film.load(index, { photo, embers, frame: scene[shape] })
        } catch {
          // The projector skips photos that do not load.
        }
      }
      if (photo.complete && photo.naturalWidth) void load()
      photo.addEventListener('load', load)
      return () => {
        latest = -1
        photo.removeEventListener('load', load)
      }
    })

    return () => {
      stops.forEach((stop) => stop())
      film.stop()
      if (projector.current === film) projector.current = undefined
    }
  }, [scenes])

  useEffect(() => {
    firstActive.current = active
    projector.current?.show(active)
  }, [active])
  useEffect(() => projector.current?.pause(paused), [paused])
  useEffect(
    () => position?.on('change', (value) => projector.current?.scroll(value)),
    [position],
  )

  return (
    <div className="absolute inset-0 overflow-hidden">
      {scenes.map((scene, index) => (
        <ScenePicture
          key={scene.photo}
          ref={(image) => {
            images.current[index] = image
          }}
          scene={scene}
          alt={alts[index] ?? ''}
          eager={eager && index === 0}
          // The film shows the photos once it is alive.
          visible={state === 'still' && index === active}
        />
      ))}
      <canvas
        ref={canvas}
        aria-hidden="true"
        className={`absolute inset-0 size-full ${state === 'alive' ? '' : 'invisible'}`}
      />
      {state !== 'alive' && (
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-[linear-gradient(to_top,var(--color-night),transparent_12%),linear-gradient(to_bottom,var(--color-night),transparent_9%)]"
        />
      )}
    </div>
  )
}
