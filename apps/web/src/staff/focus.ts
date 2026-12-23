import { useEffect, useRef } from 'react'

/**
 * A button is often gone once it did its work, and the focus with it. Then the
 * focus goes on with the same booking: in the panel if it was there, or else on
 * its row, which may be in another list by now.
 */
export function useFocusAfterChange(day: unknown) {
  const last = useRef<{ element: Element; panel: Element | null; booking: string | undefined }>(null)

  useEffect(() => {
    const remember = ({ target }: FocusEvent) => {
      if (!(target instanceof HTMLElement)) return
      last.current = {
        element: target,
        panel: target.closest('aside'),
        booking: target.closest<HTMLElement>('[data-booking]')?.dataset.booking,
      }
    }
    document.addEventListener('focusin', remember)
    return () => document.removeEventListener('focusin', remember)
  }, [])

  useEffect(() => {
    if (!last.current || last.current.element.isConnected) return
    if (document.activeElement !== document.body) return
    const { panel, booking } = last.current
    const target =
      (panel?.isConnected ? panel : null) ??
      document.querySelector(`main [data-booking="${booking}"] a`) ??
      document.querySelector('main')
    if (target instanceof HTMLElement) target.focus({ preventScroll: true })
  }, [day])
}
