import { useEffect, useRef, useState, type CSSProperties } from 'react'
import coalsTall1300 from '../assets/hero/coals-tall-1300.webp'
import coalsTall900 from '../assets/hero/coals-tall-900.webp'
import coalsWide1400 from '../assets/hero/coals-wide-1400.webp'
import coalsWide2400 from '../assets/hero/coals-wide-2400.webp'
import coalsEmbersTall from '../assets/hero/coals-embers-tall.webp'
import coalsEmbersWide from '../assets/hero/coals-embers-wide.webp'
import embersTall from '../assets/hero/embers-tall.webp'
import embersWide from '../assets/hero/embers-wide.webp'
import tall1100 from '../assets/hero/grill-tall-1100.webp'
import tall1700 from '../assets/hero/grill-tall-1700.webp'
import wide1600 from '../assets/hero/grill-wide-1600.webp'
import wide2560 from '../assets/hero/grill-wide-2560.webp'
import { isMotionPaused, prefersStill, useMotionPaused } from '../lib/motion'
import { fragmentShader, vertexShader } from './ember-shader'

/** Upright screens get their own composition, with room for the words. */
const upright = '(max-aspect-ratio: 1/1)'

/**
 * `embers` marks where the photo glows. `x` and `y` say which part of the photo stays
 * in view when the screen cuts it, `focus` where the camera slowly moves to, and `span`
 * where smoke and sparks rise. All go from 0 to 1.
 */
const scenes = {
  grill: {
    wide: { small: wide1600, large: wide2560, widths: [1600, 2560], embers: embersWide, x: 0.5, y: 0.5, focus: [0.82, 0.4], span: [0.42, 1] },
    tall: { small: tall1100, large: tall1700, widths: [1100, 1700], embers: embersTall, x: 0.5, y: 0, focus: [0.5, 0.4], span: [0, 1] },
  },
  coals: {
    wide: {
      small: coalsWide1400,
      large: coalsWide2400,
      widths: [1400, 2400],
      embers: coalsEmbersWide,
      x: 0,
      y: 0.5,
      focus: [0.2, 0.5],
      span: [0, 0.5],
    },
    tall: {
      small: coalsTall900,
      large: coalsTall1300,
      widths: [900, 1300],
      embers: coalsEmbersTall,
      x: 0.5,
      y: 1,
      focus: [0.5, 0.8],
      span: [0, 1],
    },
  },
}

type Scene = keyof typeof scenes
type Shape = 'wide' | 'tall'
type Art = (typeof scenes)[Scene][Shape]

const srcSet = ({ small, large, widths }: Art) =>
  `${small} ${widths[0]}w, ${large} ${widths[1]}w`


/**
 * A photograph of fire. It is a normal image that a canvas draws alive. Without WebGL,
 * or when the visitor prefers less motion, the still image shows instead.
 */
export function EmberPhoto({ scene, alt, eager }: { scene: Scene; alt: string; eager?: boolean }) {
  const image = useRef<HTMLImageElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const fire = useRef<Fire>(undefined)
  const paused = useMotionPaused()
  const [state, setState] = useState<'waiting' | 'alive' | 'still'>(() =>
    prefersStill() ? 'still' : 'waiting',
  )

  useEffect(() => {
    const photo = image.current
    const surface = canvas.current
    if (!photo || !surface || prefersStill()) return

    let latest = 0
    let time = 0
    const start = async () => {
      const turn = ++latest
      try {
        await photo.decode()
        // The loaded photo decides, because the browser swaps it when the screen turns.
        const art = scenes[scene][photo.naturalWidth < photo.naturalHeight ? 'tall' : 'wide']
        const embers = new Image()
        embers.src = art.embers
        await embers.decode()
        // A newer photo arrived in the meantime, or the page is gone.
        if (turn !== latest) return
        time = fire.current?.stop() ?? time
        fire.current = light(surface, photo, embers, art, time, () => setState('still'))
        fire.current.pause(isMotionPaused())
        setState('alive')
      } catch {
        if (turn === latest) setState('still')
      }
    }

    if (photo.complete) void start()
    photo.addEventListener('load', start)
    return () => {
      latest = -1
      photo.removeEventListener('load', start)
      fire.current?.stop()
      fire.current = undefined
    }
  }, [scene])

  useEffect(() => fire.current?.pause(paused), [paused])

  const { wide, tall } = scenes[scene]

  return (
    <div className="absolute inset-0 overflow-hidden">
      <picture>
        <source media={upright} srcSet={srcSet(tall)} sizes="max(100vw, 72vh)" />
        <img
          ref={image}
          src={wide.small}
          srcSet={srcSet(wide)}
          sizes="max(100vw, 178vh)"
          alt={alt}
          fetchPriority={eager ? 'high' : undefined}
          style={
            {
              '--wide': `${wide.x * 100}% ${wide.y * 100}%`,
              '--tall': `${tall.x * 100}% ${tall.y * 100}%`,
            } as CSSProperties
          }
          className={`size-full object-cover object-(--wide) upright:object-(--tall) transition-opacity duration-1000 ${
            state === 'still' ? 'opacity-100' : 'opacity-0'
          }`}
        />
      </picture>
      <canvas
        ref={canvas}
        aria-hidden="true"
        className={`absolute inset-0 size-full ${state === 'alive' ? '' : 'invisible'}`}
      />
      {/* Where the fire meets the next section, it fades into the dark. */}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-[linear-gradient(to_top,var(--color-night),transparent_12%),linear-gradient(to_bottom,var(--color-night),transparent_9%)]"
      />
    </div>
  )
}

interface Fire {
  pause: (paused: boolean) => void
  /** Ends the fire and returns how long it has burned, so that another can go on from there. */
  stop: () => number
}

function light(
  canvas: HTMLCanvasElement,
  photo: HTMLImageElement,
  embers: HTMLImageElement,
  art: Art,
  startTime: number,
  onLost: () => void,
): Fire {
  const gl = canvas.getContext('webgl2', {
    alpha: false,
    antialias: false,
    // Without a graphics card the fire would slow the whole page down.
    failIfMajorPerformanceCaveat: true,
  })
  if (!gl) throw new Error('WebGL is not available')

  const program = gl.createProgram()
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertexShader],
    [gl.FRAGMENT_SHADER, fragmentShader],
  ] as const) {
    const shader = gl.createShader(type)
    if (!shader) throw new Error('WebGL context lost')
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
    // It lives on for as long as the program does.
    gl.deleteShader(shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error('Shader failed')
  gl.useProgram(program)

  const corners = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, corners)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  const corner = gl.getAttribLocation(program, 'corner')
  gl.enableVertexAttribArray(corner)
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0)

  const uniform = (name: string) => gl.getUniformLocation(program, name)
  const textures = [photo, embers].map((source, unit) => {
    const texture = gl.createTexture()
    gl.activeTexture(gl.TEXTURE0 + unit)
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source)
    gl.generateMipmap(gl.TEXTURE_2D)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.uniform1i(uniform(unit === 0 ? 'photo' : 'embers'), unit)
    return texture
  })
  gl.uniform2fv(uniform('focus'), art.focus)
  gl.uniform2fv(uniform('span'), art.span)

  const breath = { x: 0.7, y: 0.5, strength: 0, target: 0 }
  const blow = (event: PointerEvent) => {
    const box = canvas.getBoundingClientRect()
    breath.x += ((event.clientX - box.left) / box.width - breath.x) * 0.35
    breath.y += ((event.clientY - box.top) / box.height - breath.y) * 0.35
    breath.target = 1
  }

  let time = startTime
  const uniforms = { time: uniform('time'), breath: uniform('breath'), blowing: uniform('blowing') }
  const render = () => {
    gl.uniform1f(uniforms.time, time)
    gl.uniform2f(uniforms.breath, breath.x, breath.y)
    gl.uniform1f(uniforms.blowing, breath.strength)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }

  const photoAspect = photo.naturalWidth / photo.naturalHeight
  let quality = 1
  const resize = () => {
    const { clientWidth: width, clientHeight: height } = canvas
    if (!width || !height) return
    // Sharp enough for the photo without asking too much of a phone.
    const density = Math.min(devicePixelRatio, 2, 2200 / Math.max(width, height)) * quality
    canvas.width = Math.round(width * density)
    canvas.height = Math.round(height * density)
    gl.viewport(0, 0, canvas.width, canvas.height)

    // The same crop as `object-fit: cover`.
    const aspect = width / height
    const crop = [Math.min(1, aspect / photoAspect), Math.min(1, photoAspect / aspect)] as const
    gl.uniform2f(uniform('crop'), ...crop)
    gl.uniform2f(uniform('offset'), (1 - crop[0]) * art.x, (1 - crop[1]) * art.y)
    gl.uniform1f(uniform('aspect'), aspect)
    // A new size clears the canvas, so it is drawn before anyone sees it empty.
    render()
  }

  const watchPace = pacer(
    (value) => {
      quality = value
      resize()
    },
    () => lost(),
  )

  let frame = 0
  let last = 0
  const draw = (now: number) => {
    // Leaving the tab does not make the fire jump ahead.
    const passed = now - last
    last = now
    time += Math.min(passed, 50) / 1000
    breath.target *= 0.985
    breath.strength += (breath.target - breath.strength) * 0.03
    render()
    frame = requestAnimationFrame(draw)
    watchPace(passed)
  }

  let inView = false
  let paused = false
  const update = () => {
    cancelAnimationFrame(frame)
    if (!inView || paused) return
    last = performance.now()
    frame = requestAnimationFrame(draw)
  }

  const resizing = new ResizeObserver(resize)
  resizing.observe(canvas)
  resize()
  const watching = new IntersectionObserver(([entry]) => {
    inView = entry?.isIntersecting ?? false
    update()
  })
  watching.observe(canvas)
  addEventListener('pointermove', blow, { passive: true })

  const stop = () => {
    cancelAnimationFrame(frame)
    resizing.disconnect()
    watching.disconnect()
    removeEventListener('pointermove', blow)
    canvas.removeEventListener('webglcontextlost', lost)
    textures.forEach((texture) => gl.deleteTexture(texture))
    gl.deleteBuffer(corners)
    gl.deleteProgram(program)
    return time
  }
  const lost = () => {
    stop()
    onLost()
  }
  canvas.addEventListener('webglcontextlost', lost)

  return {
    pause: (value) => {
      paused = value
      update()
    },
    stop,
  }
}

/**
 * A slow device gets fewer pixels instead of a stuttering page. If that does not make it
 * faster, the pixels were not the cause, for example with a 30 Hz limit to save power, and
 * they come back. When nothing helps, the fire gives up. Times are in milliseconds.
 */
function pacer(setQuality: (quality: number) => void, giveUp: () => void) {
  const slow = 26
  const hopeless = 70
  // Loading the page is slow on any device, so the start does not count.
  let warmUp = 800
  let quality = 1
  let frames = 0
  let total = 0
  let before = Infinity
  let settled = false

  const settle = (average: number) => {
    settled = true
    if (average > hopeless) giveUp()
    else setQuality(1)
  }

  return (passed: number) => {
    if (settled) return
    if (warmUp > 0) {
      warmUp -= passed
      return
    }
    frames += 1
    total += passed
    if (frames < 50 && total < 1500) return
    const average = total / frames
    frames = total = 0

    if (average <= slow) {
      before = Infinity
    } else if (average > before * 0.85) {
      settle(average)
    } else if (quality > 0.4) {
      before = average
      quality *= 0.7
      setQuality(quality)
    } else if (average > hopeless) {
      settle(average)
    }
  }
}
