import { useSyncExternalStore } from 'react'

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

// Films move by themselves, and the visitor can stop them all at once.
let paused = false
let films = 0
const listeners = new Set<() => void>()
const tell = () => listeners.forEach((changed) => changed())
const listen = (changed: () => void) => {
  listeners.add(changed)
  return () => listeners.delete(changed)
}

export function setMotionPaused(value: boolean) {
  paused = value
  tell()
}

/** Says that a film is running. Call the result when it ends. */
export function filmStarted() {
  films += 1
  tell()
  return () => {
    films -= 1
    tell()
  }
}

export const isMotionPaused = () => paused
export const useMotionPaused = () => useSyncExternalStore(listen, isMotionPaused)
export const useFilmRunning = () => useSyncExternalStore(listen, () => films > 0)
