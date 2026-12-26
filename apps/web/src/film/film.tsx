import type { MotionValue } from 'motion/react'
import { useEffect, useRef, useState, type CSSProperties, type Ref } from 'react'
import { filmStarted, isMotionPaused, useMotionPaused } from '../lib/motion'
import { photoFile, photoSrcSet } from '../lib/photos'
import { createProjector, setStage, type Projector, type Stage } from './projector'
import type { Scene } from './scenes'

const upright = '(max-aspect-ratio: 1/1)'
/** Only the first film of a visit comes up slowly from the dark. */
let visited = false
/** Photos this close to the current one are kept ready, the others leave the memory. */
const near = 2

interface ScenePictureProps {
  scene: Scene
  alt: string
  eager?: boolean | undefined
  visible?: boolean
  onLoad?: () => void
  ref?: Ref<HTMLImageElement>
}

/** A scene as a normal image that fills its box. */
export function ScenePicture({
  scene,
  alt,
  eager,
  visible = true,
  onLoad,
  ref,
}: ScenePictureProps) {
  const { photo, wide, tall } = scene
  return (
    <picture>
      <source media={upright} srcSet={photoSrcSet(`${photo}-tall`)} sizes="max(100vw, 72vh)" />
      <img
        ref={ref}
        onLoad={onLoad}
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

async function fetchBitmap(url = '') {
  const response = await fetch(url)
  return createImageBitmap(await response.blob())
}

interface Loader {
  want: (wanted: boolean) => void
  changed: () => void
  stop: () => void
}

interface FilmProps {
  scenes: Scene[]
  /** The text alternative of each scene. */
  alts: string[]
  active: number
  /** The scroll position, counted in scenes. */
  position?: MotionValue<number>
  eager?: boolean
  /** The light is already on, even in the first film of a visit. */
  lit?: boolean
}

/**
 * Photographs that move, and change into each other. They are normal images that a
 * canvas draws alive. Without WebGL, or when the visitor prefers less motion, the images
 * show instead and fade into each other.
 */
export function Film({ scenes, alts, active, position, eager, lit }: FilmProps) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const images = useRef<(HTMLImageElement | null)[]>([])
  const projector = useRef<Projector>(undefined)
  const loaders = useRef<Loader[]>([])
  const activeNow = useRef(active)
  const paused = useMotionPaused()
  const [state, setState] = useState<'waiting' | 'alive' | 'still'>('waiting')
  const [firstLight] = useState(() => (lit || visited ? 2 : 0))

  useEffect(() => {
    const surface = canvas.current
    if (!surface) return

    const release = () => {
      loaders.current.forEach(({ stop }) => stop())
      loaders.current = []
      projector.current = undefined
    }
    const giveUp = () => {
      release()
      setState('still')
    }

    const start = (stage: Stage) => {
      const ready = () => setState('alive')
      const film = createProjector(stage, surface, activeNow.current, firstLight, ready, giveUp)
      projector.current = film
      film.pause(isMotionPaused())

      loaders.current = scenes.map((scene, index) => {
        let latest = 0
        let loaded = false
        let file = ''
        const load = async () => {
          const photo = images.current[index]
          if (!photo) return
          const turn = ++latest
          loaded = true
          try {
            await photo.decode()
            file = photo.currentSrc
            // The loaded photo decides, because the browser swaps it when the screen turns.
            const shape = photo.naturalWidth < photo.naturalHeight ? 'tall' : 'wide'
            // Bitmaps are decoded in the background, so that scrolling stays smooth.
            const [bitmap, embers] = await Promise.all([
              createImageBitmap(photo),
              scene.embers ? fetchBitmap(photoFile(`${scene.photo}-embers-${shape}`)) : undefined,
            ])
            // A newer photo may have arrived in the meantime, or this one is no longer needed.
            if (turn === latest) film.load(index, { photo: bitmap, embers, frame: scene[shape] })
            bitmap.close()
            embers?.close()
          } catch {
            // Without all photos there is no film. The images show what they have.
            if (turn !== latest) return
            film.stop()
            giveUp()
          }
        }
        return {
          want: (wanted) => {
            if (wanted && !loaded) void load()
            if (wanted || !loaded) return
            latest += 1
            loaded = false
            film.unload(index)
          },
          // The browser has a new file for this photo, for example after the screen turned.
          changed: () => {
            if (loaded && images.current[index]?.currentSrc !== file) void load()
          },
          stop: () => {
            latest = -1
          },
        }
      })
      loaders.current.forEach(({ want }, index) =>
        want(Math.abs(index - activeNow.current) <= near),
      )
    }

    let left = false
    setStage(surface)
      .then((stage) => {
        if (left) stage.gl.deleteProgram(stage.program)
        else start(stage)
      })
      .catch(() => {
        if (!left) giveUp()
      })

    return () => {
      left = true
      projector.current?.stop()
      release()
    }
  }, [scenes, firstLight])

  useEffect(() => {
    visited = true
  }, [])

  useEffect(() => {
    activeNow.current = active
    projector.current?.show(active)
    loaders.current.forEach(({ want }, index) => want(Math.abs(index - active) <= near))
  }, [active])
  useEffect(() => projector.current?.pause(paused), [paused])
  useEffect(() => (state === 'alive' ? filmStarted() : undefined), [state])
  useEffect(() => position?.on('change', (value) => projector.current?.scroll(value)), [position])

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
          onLoad={() => loaders.current[index]?.changed()}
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
