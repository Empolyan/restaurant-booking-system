import { useEffect } from 'react'

/** Where the last press was: a place on the screen, or whatever had the focus. */
type Press = { x: number; y: number } | 'keyboard'

/** About as long as a double click may take. */
const holdMs = 600
/** Less than from one row to the next, so that another row never has to wait. */
const reach = 30

let latest: Press = 'keyboard'
let held: Press | undefined
let timer: ReturnType<typeof setTimeout> | undefined

function hold(press: Press) {
  held = press
  clearTimeout(timer)
  timer = setTimeout(() => (held = undefined), holdMs)
}

/**
 * Call it when a press changes what stands in its place, such as a list that
 * moves up. The second half of a double click would then act on something that
 * nobody chose, so for a moment that place, or the same key, does nothing.
 * The result does it again, for what only changes with the answer of the API.
 */
export function holdPress() {
  const press = latest
  hold(press)
  return () => hold(press)
}

export function usePressGuard() {
  useEffect(() => {
    let isSecond = false

    function swallow(event: Event) {
      if (!isSecond) return
      event.preventDefault()
      event.stopImmediatePropagation()
      // The press ends here. Screen readers can send the next click without a press before it.
      if (event.type === 'click' || event.type === 'keyup') isSecond = false
    }

    function onPointerDown(event: PointerEvent) {
      const { clientX: x, clientY: y } = event
      isSecond = typeof held === 'object' && Math.hypot(x - held.x, y - held.y) < reach
      if (!isSecond) latest = { x, y }
      swallow(event)
    }

    function onKeyDown(event: KeyboardEvent) {
      const isPress = event.key === 'Enter' || event.key === ' '
      // Whoever goes on with another key means the next press.
      if (!isPress && held === 'keyboard') held = undefined
      isSecond = isPress && held === 'keyboard'
      if (isSecond && event.repeat) hold('keyboard')
      if (isPress && !isSecond) latest = 'keyboard'
      swallow(event)
    }

    const abort = new AbortController()
    // Before any other listener. What follows a press that is swallowed goes with it.
    const options = { capture: true, signal: abort.signal }
    window.addEventListener('pointerdown', onPointerDown, options)
    window.addEventListener('keydown', onKeyDown, options)
    for (const type of ['pointerup', 'mousedown', 'mouseup', 'click', 'keyup']) {
      window.addEventListener(type, swallow, options)
    }
    return () => abort.abort()
  }, [])
}
