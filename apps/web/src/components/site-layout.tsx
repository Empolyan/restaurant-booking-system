import { useLingui } from '@lingui/react/macro'
import { useLocation, useMatches } from '@tanstack/react-router'
import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react'
import { I18nProvider } from 'react-aria-components'
import { intlLocale } from '../i18n'
import { Footer } from './footer'
import { Header } from './header'

/** What every public page shares. The staff dashboard has a layout of its own. */
export function SiteLayout({ children }: { children: ReactNode }) {
  const { i18n } = useLingui()
  const location = useLocation()

  // The location changes when a link is pressed, and this only once its page is there.
  const page = useMatches({ select: (matches) => matches.at(-1)?.pathname })
  const pageBefore = useRef(page)

  // Only the old page takes part in the fade between pages, on top of the new one. A page
  // that takes part cannot be clicked until the end.
  useLayoutEffect(() => {
    const { style } = document.documentElement
    style.viewTransitionName = 'none'
    const captured = setTimeout(() => (style.viewTransitionName = ''), 400)
    return () => clearTimeout(captured)
  }, [page])

  // The keyboard goes on from the new page, or from the part of it that a link leads to.
  useEffect(() => {
    const isNew = page !== pageBefore.current
    pageBefore.current = page
    const part = document.getElementById(location.hash)
    const start = part ?? (isNew ? document.getElementById('content') : null)
    start?.focus({ preventScroll: true })
  }, [location, page])

  return (
    // Calendars and other controls follow the language of the page, not of the browser.
    <I18nProvider locale={intlLocale(i18n.locale)}>
      <div className="flex min-h-dvh flex-col">
        <Header />
        <main id="content" tabIndex={-1} className="outline-none">
          {children}
        </main>
        <Footer />
      </div>
    </I18nProvider>
  )
}
