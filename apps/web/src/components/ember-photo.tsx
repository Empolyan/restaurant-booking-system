import { useEffect, useRef, useState } from 'react'
import embersTall from '../assets/hero/embers-tall.webp'
import embersWide from '../assets/hero/embers-wide.webp'
import tall1100 from '../assets/hero/grill-tall-1100.webp'
import tall1700 from '../assets/hero/grill-tall-1700.webp'
import wide1600 from '../assets/hero/grill-wide-1600.webp'
import wide2560 from '../assets/hero/grill-wide-2560.webp'
import { fragmentShader, vertexShader } from './ember-shader'

/** Upright screens get their own composition, with room for the words below. */
const upright = '(max-aspect-ratio: 1/1)'
/** Which part of the photo stays in view when the screen cuts it, from 0 to 1. */
const positions = { wide: { x: 0.5, y: 0.5 }, tall: { x: 0.5, y: 0 } }
const prefersStill = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * The opening photograph. It is a normal image that a canvas draws alive. Without
 * WebGL, or when the visitor prefers less motion, the still image shows instead.
 */
export function EmberPhoto({ alt }: { alt: string }) {
  const image = useRef<HTMLImageElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [state, setState] = useState<'waiting' | 'alive' | 'still'>(() =>
    prefersStill() ? 'still' : 'waiting',
  )

  useEffect(() => {
    const photo = image.current
    const surface = canvas.current
    if (!photo || !surface || prefersStill()) return

    let stop: (() => void) | undefined
    let cancelled = false
    const start = async () => {
      stop?.()
      try {
        await photo.decode()
        const embers = new Image()
        embers.src = matchMedia(upright).matches ? embersTall : embersWide
        await embers.decode()
        if (cancelled) return
        stop = play(surface, photo, embers, () => setState('still'))
        setState('alive')
      } catch {
        if (!cancelled) setState('still')
      }
    }

    void start()
    const orientation = matchMedia(upright)
    // The browser swaps the image source first, and `decode` then waits for it.
    const restart = () => requestAnimationFrame(() => void start())
    orientation.addEventListener('change', restart)
    return () => {
      cancelled = true
      orientation.removeEventListener('change', restart)
      stop?.()
    }
  }, [])

  return (
    <div className="absolute inset-0 overflow-hidden">
      <picture>
        <source media={upright} srcSet={`${tall1100} 1100w, ${tall1700} 1700w`} sizes="135vh" />
        <img
          ref={image}
          src={wide1600}
          srcSet={`${wide1600} 1600w, ${wide2560} 2560w`}
          sizes="max(100vw, 178vh)"
          alt={alt}
          fetchPriority="high"
          className={`size-full object-cover object-center upright:object-top transition-opacity duration-1000 ${
            state === 'still' ? 'opacity-100' : 'opacity-0'
          }`}
        />
      </picture>
      <canvas
        ref={canvas}
        aria-hidden="true"
        className={`absolute inset-0 size-full ${state === 'alive' ? '' : 'invisible'}`}
      />
    </div>
  )
}

function play(
  canvas: HTMLCanvasElement,
  photo: HTMLImageElement,
  embers: HTMLImageElement,
  onLost: () => void,
) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false })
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
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error('Shader failed')
  gl.useProgram(program)

  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0)
  gl.vertexAttribPointer(gl.getAttribLocation(program, 'corner'), 2, gl.FLOAT, false, 0, 0)

  const uniform = (name: string) => gl.getUniformLocation(program, name)
  ;[photo, embers].forEach((source, unit) => {
    gl.activeTexture(gl.TEXTURE0 + unit)
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source)
    gl.generateMipmap(gl.TEXTURE_2D)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.uniform1i(uniform(unit === 0 ? 'photo' : 'embers'), unit)
  })

  const photoAspect = photo.naturalWidth / photo.naturalHeight
  const resize = () => {
    const { clientWidth: width, clientHeight: height } = canvas
    if (!width || !height) return
    // Sharp enough for the photo without asking too much of a phone.
    const density = Math.min(devicePixelRatio, 2, 2200 / Math.max(width, height))
    canvas.width = Math.round(width * density)
    canvas.height = Math.round(height * density)
    gl.viewport(0, 0, canvas.width, canvas.height)

    // The same crop as `object-fit: cover`.
    const aspect = width / height
    const crop = [Math.min(1, aspect / photoAspect), Math.min(1, photoAspect / aspect)] as const
    const { x, y } = photoAspect < 1 ? positions.tall : positions.wide
    gl.uniform2f(uniform('crop'), ...crop)
    gl.uniform2f(uniform('offset'), (1 - crop[0]) * x, (1 - crop[1]) * y)
    gl.uniform1f(uniform('aspect'), aspect)
  }

  const breath = { x: 0.7, y: 0.5, strength: 0, target: 0 }
  const blow = (event: PointerEvent) => {
    const box = canvas.getBoundingClientRect()
    breath.x += ((event.clientX - box.left) / box.width - breath.x) * 0.35
    breath.y += ((event.clientY - box.top) / box.height - breath.y) * 0.35
    breath.target = 1
  }

  let frame = 0
  let time = 0
  let last = 0
  const uniforms = { time: uniform('time'), breath: uniform('breath'), blowing: uniform('blowing') }
  const draw = (now: number) => {
    // Leaving the tab does not make the fire jump ahead.
    time += Math.min((now - last) / 1000, 0.05)
    last = now
    breath.target *= 0.985
    breath.strength += (breath.target - breath.strength) * 0.03
    gl.uniform1f(uniforms.time, time)
    gl.uniform2f(uniforms.breath, breath.x, breath.y)
    gl.uniform1f(uniforms.blowing, breath.strength)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    frame = requestAnimationFrame(draw)
  }

  const resizing = new ResizeObserver(resize)
  resizing.observe(canvas)
  resize()
  // Out of view, nothing is drawn.
  const watching = new IntersectionObserver(([entry]) => {
    cancelAnimationFrame(frame)
    if (entry?.isIntersecting) frame = requestAnimationFrame(draw)
  })
  watching.observe(canvas)
  addEventListener('pointermove', blow, { passive: true })
  canvas.addEventListener('webglcontextlost', onLost)

  return () => {
    cancelAnimationFrame(frame)
    resizing.disconnect()
    watching.disconnect()
    removeEventListener('pointermove', blow)
    canvas.removeEventListener('webglcontextlost', onLost)
  }
}
