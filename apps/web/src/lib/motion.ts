import { useSyncExternalStore } from 'react'

export const prefersStill = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** Whether a CSS media query matches, kept up to date. */
export function useMedia(query: string) {
  return useSyncExternalStore(
    (changed) => {
      const media = matchMedia(query)
      media.addEventListener('change', changed)
      return () => media.removeEventListener('change', changed)
    },
    () => matchMedia(query).matches,
  )
}

// The visitor can stop everything that moves by itself: the fires and the candle.
let paused = false
const listeners = new Set<() => void>()

export function setMotionPaused(value: boolean) {
  paused = value
  listeners.forEach((changed) => changed())
}

export const isMotionPaused = () => paused

export function useMotionPaused() {
  return useSyncExternalStore(
    (changed) => {
      listeners.add(changed)
      return () => listeners.delete(changed)
    },
    isMotionPaused,
  )
}
