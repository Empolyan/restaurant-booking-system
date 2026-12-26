import { fragmentShader, vertexShader } from './shader'
import type { Frame } from './scenes'

export interface Slide {
  photo: ImageBitmap
  embers: ImageBitmap | undefined
  frame: Frame
}

export interface Projector {
  /** Adds a photo, or replaces it after the screen turned. */
  load: (index: number, slide: Slide) => void
  /** Frees a photo that is far away. It can be loaded again. */
  unload: (index: number) => void
  /** Changes to a photo, with a change that always runs to its end. */
  show: (index: number) => void
  /** How far the visitor has scrolled, counted in photos. */
  scroll: (position: number) => void
  pause: (paused: boolean) => void
  stop: () => void
}

interface Loaded {
  frame: Frame
  /** Width divided by height. */
  shape: number
  texture: WebGLTexture
  map: WebGLTexture | null
}

export interface Stage {
  gl: WebGL2RenderingContext
  program: WebGLProgram
}

/**
 * Prepares the graphics card. That can take a third of a second, in which the page still
 * has to answer, so this asks from time to time instead of waiting for it.
 */
export async function setStage(canvas: HTMLCanvasElement): Promise<Stage> {
  const gl = canvas.getContext('webgl2', {
    alpha: false,
    antialias: false,
    // Without a graphics card the film would slow the whole page down.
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
  const parallel = gl.getExtension('KHR_parallel_shader_compile')
  while (parallel && !gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR)) {
    await new Promise((resolve) => setTimeout(resolve, 10))
  }
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(gl.getProgramInfoLog(program) ?? 'Shader failed')
  }
  return { gl, program }
}

/** How long a change of photo takes, in seconds. */
const changeTime = 1.4
/** Starts at once, so that the page answers, and settles gently. */
const ease = (t: number) => 1 - (1 - t) ** 1.9 * (1 + 0.9 * t)

/**
 * Shows photos on a canvas and changes between them. Every change that starts also
 * ends, so the page never rests between two photos.
 */
export function createProjector(
  { gl, program }: Stage,
  canvas: HTMLCanvasElement,
  first: number,
  /** How far the first light has come, in seconds. At 0 the screen is still dark. */
  firstLight: number,
  onReady: () => void,
  onLost: () => void,
): Projector {
  gl.useProgram(program)

  const corners = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, corners)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  const corner = gl.getAttribLocation(program, 'corner')
  gl.enableVertexAttribArray(corner)
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0)

  const locations = new Map<string, WebGLUniformLocation | null>()
  const uniform = (name: string) => {
    if (!locations.has(name)) locations.set(name, gl.getUniformLocation(program, name))
    return locations.get(name) ?? null
  }
  ;['photoA', 'photoB', 'embersA', 'embersB'].forEach((name, unit) =>
    gl.uniform1i(uniform(name), unit),
  )

  const upload = (source: TexImageSource) => {
    const texture = gl.createTexture()
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source)
    gl.generateMipmap(gl.TEXTURE_2D)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    return texture
  }

  const slides = new Map<number, Loaded>()
  /** Photos to free once they have left the screen. */
  const leaving = new Set<number>()
  const forget = ({ texture, map }: Loaded) => {
    gl.deleteTexture(texture)
    gl.deleteTexture(map)
  }
  const unload = (index: number) => {
    leaving.add(index)
    const slide = slides.get(index)
    if (!slide || index === current || index === next) return
    forget(slide)
    slides.delete(index)
  }

  // Seconds. `shownAt` says when each photo came, for its slow approach.
  let time = 0
  let since = firstLight
  const shownAt = new Map<number, number>()
  let current = first
  let next: number | undefined
  let wanted = first
  let progress = 0
  let position = first
  let smoothPosition = first
  const breath = { x: 0.7, y: 0.5, strength: 0, target: 0 }

  const bind = (side: 'A' | 'B', index: number) => {
    const slide = slides.get(index)
    if (!slide) return
    const { frame, shape } = slide
    const unit = side === 'A' ? 0 : 1
    gl.activeTexture(gl.TEXTURE0 + unit)
    gl.bindTexture(gl.TEXTURE_2D, slide.texture)
    gl.activeTexture(gl.TEXTURE2 + unit)
    gl.bindTexture(gl.TEXTURE_2D, slide.map ?? slide.texture)

    // The same crop as `object-fit: cover`.
    const aspect = canvas.width / canvas.height
    const width = Math.min(1, aspect / shape)
    const height = Math.min(1, shape / aspect)
    gl.uniform4f(
      uniform(`frame${side}`),
      (1 - width) * frame.x,
      (1 - height) * frame.y,
      width,
      height,
    )
    gl.uniform2fv(uniform(`focus${side}`), frame.focus)
    gl.uniform3f(uniform(`candle${side}`), ...(frame.candle ?? [0, 0]), frame.candle ? 1 : 0)
    gl.uniform2f(uniform(`glow${side}`), slide.map ? 1 : 0, time - (shownAt.get(index) ?? time))
  }

  const render = () => {
    if (!slides.has(current)) return
    bind('A', current)
    bind('B', next ?? current)
    const drift = (index: number) => Math.max(-1, Math.min(1, smoothPosition - index)) * 0.035
    gl.uniform2f(uniform('drift'), drift(current), drift(next ?? current))
    gl.uniform1f(uniform('change'), next === undefined ? 0 : ease(progress))
    gl.uniform1f(uniform('aspect'), canvas.width / canvas.height)
    gl.uniform1f(uniform('time'), time)
    gl.uniform1f(uniform('since'), since)
    gl.uniform2f(uniform('breath'), breath.x, breath.y)
    gl.uniform1f(uniform('blowing'), breath.strength)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }

  /** Shows the wanted photo at once and fully lit, without a change. */
  const settle = () => {
    if (slides.has(wanted)) {
      const before = [current, next]
      current = wanted
      next = undefined
      progress = 0
      before.forEach((index) => index !== undefined && leaving.has(index) && unload(index))
    }
    since = Math.max(since, 5)
    smoothPosition = position
    render()
  }

  /** Moves the change on, or starts the next one. */
  const advance = (seconds: number) => {
    if (next !== undefined) {
      if (wanted === current) {
        // Turned back halfway: the same change runs the other way.
        ;[current, next] = [next, current]
        progress = 1 - progress
      }
      // Someone who scrolls on quickly does not have to wait.
      progress += (seconds / changeTime) * (wanted === next ? 1 : 2.6)
      if (progress < 1) return
      const before = current
      current = next
      next = undefined
      progress = 0
      if (leaving.has(before)) unload(before)
    }
    if (wanted !== current && slides.has(wanted)) {
      next = wanted
      shownAt.set(next, time)
    }
  }

  let quality = 1
  const resize = () => {
    const { clientWidth: width, clientHeight: height } = canvas
    if (!width || !height) return
    // Sharp enough for the photos without asking too much of a phone.
    const density = Math.min(devicePixelRatio, 2, 2200 / Math.max(width, height)) * quality
    canvas.width = Math.round(width * density)
    canvas.height = Math.round(height * density)
    gl.viewport(0, 0, canvas.width, canvas.height)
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
    const passed = now - last
    last = now
    // Leaving the tab does not make the film jump ahead.
    const seconds = Math.min(passed, 50) / 1000
    time += seconds
    if (slides.has(current)) since += seconds
    breath.target *= 0.985
    breath.strength += (breath.target - breath.strength) * 0.03
    smoothPosition += (position - smoothPosition) * (1 - Math.exp(-seconds * 7))
    advance(seconds)
    render()
    frame = requestAnimationFrame(draw)
    // A gap without frames, such as a hidden tab, says little about the device.
    watchPace(Math.min(passed, 200))
  }

  let inView = false
  let paused = false
  const update = () => {
    cancelAnimationFrame(frame)
    if (!inView || paused) return
    last = performance.now()
    frame = requestAnimationFrame(draw)
  }

  const blow = (event: PointerEvent) => {
    const box = canvas.getBoundingClientRect()
    breath.x += ((event.clientX - box.left) / box.width - breath.x) * 0.35
    breath.y += ((event.clientY - box.top) / box.height - breath.y) * 0.35
    breath.target = 1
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

  let ready = false
  /** Says once that there is something to see. */
  const begin = () => {
    if (!ready) onReady()
    ready = true
  }
  let stopped = false
  const stop = () => {
    stopped = true
    cancelAnimationFrame(frame)
    resizing.disconnect()
    watching.disconnect()
    removeEventListener('pointermove', blow)
    canvas.removeEventListener('webglcontextlost', lost)
    slides.forEach(forget)
    slides.clear()
    gl.deleteBuffer(corners)
    gl.deleteProgram(program)
  }
  const lost = () => {
    stop()
    onLost()
  }
  canvas.addEventListener('webglcontextlost', lost)

  return {
    load: (index, { photo, embers, frame }) => {
      if (stopped) return
      leaving.delete(index)
      const old = slides.get(index)
      slides.set(index, {
        frame,
        shape: photo.width / photo.height,
        texture: upload(photo),
        map: embers ? upload(embers) : null,
      })
      if (old) forget(old)
      // The visitor may have started anywhere on the page, so the first photo that is
      // wanted opens the film. While the movement is stopped, photos change at once.
      if (index === wanted && !slides.has(current)) current = index
      if (index === wanted && paused) settle()
      if (index !== current) return
      begin()
      render()
    },
    unload,
    show: (index) => {
      wanted = index
      if (slides.has(index) && !slides.has(current)) {
        // It was loaded before anyone wanted it, so the film can begin only now.
        current = index
        begin()
      }
      if (paused) settle()
    },
    scroll: (value) => {
      position = value
    },
    pause: (value) => {
      paused = value
      // Never stop halfway between two photos.
      if (paused) settle()
      update()
    },
    stop,
  }
}

/**
 * A slow device gets fewer pixels instead of a stuttering page. If that does not make it
 * faster, the pixels were not the cause, for example with a 30 Hz limit to save power, and
 * they come back. When nothing helps, the film gives up. Times are in milliseconds.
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
