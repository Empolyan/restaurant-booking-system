import { useLingui } from '@lingui/react/macro'
import { useLocation } from '@tanstack/react-router'
import { useEffect, type ReactNode } from 'react'
import { I18nProvider } from 'react-aria-components'
import { intlLocale } from '../i18n'
import { Footer } from './footer'
import { Header } from './header'

/** What every public page shares. The staff dashboard has a layout of its own. */
export function SiteLayout({ children }: { children: ReactNode }) {
  const { i18n } = useLingui()
  const location = useLocation()

  // After a jump within the page, the keyboard goes on from there and not from the header.
  useEffect(() => {
    if (location.hash) document.getElementById(location.hash)?.focus({ preventScroll: true })
  }, [location])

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
