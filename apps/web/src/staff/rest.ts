import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'

const restAfterMs = 30 * 60_000

let resting = false
export const isResting = () => resting

/**
 * Stops asking for news when nobody touched the demo for long, and says whether that
 * is so. A tab that someone forgot would otherwise keep the database awake, which is
 * free for a number of hours a month. The team can leave its screen on.
 */
export function useRest(isDemo: boolean) {
  const queryClient = useQueryClient()
  const [shown, setShown] = useState(false)

  useEffect(() => {
    if (!isDemo) return
    let timer: ReturnType<typeof setTimeout>
    const change = (next: boolean) => {
      resting = next
      setShown(next)
    }
    const wake = () => {
      clearTimeout(timer)
      timer = setTimeout(() => change(true), restAfterMs)
      if (!resting) return
      change(false)
      void queryClient.invalidateQueries({ queryKey: ['staff', 'day'] })
    }
    wake()
    const abort = new AbortController()
    for (const type of ['pointerdown', 'pointermove', 'keydown', 'visibilitychange']) {
      window.addEventListener(type, wake, { passive: true, signal: abort.signal })
    }
    return () => {
      clearTimeout(timer)
      abort.abort()
      change(false)
    }
  }, [isDemo, queryClient])

  return shown
}
