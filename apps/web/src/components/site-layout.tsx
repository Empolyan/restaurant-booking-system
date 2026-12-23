import { useLocation } from '@tanstack/react-router'
import { useEffect, type ReactNode } from 'react'
import { Footer } from './footer'
import { Header } from './header'

/** What every public page shares. The staff dashboard has a layout of its own. */
export function SiteLayout({ children }: { children: ReactNode }) {
  const location = useLocation()

  // After a jump within the page, the keyboard goes on from there and not from the header.
  useEffect(() => {
    if (location.hash) document.getElementById(location.hash)?.focus({ preventScroll: true })
  }, [location])

  return (
    <div className="flex min-h-dvh flex-col">
      <Header />
      <main id="content" tabIndex={-1} className="outline-none">
        {children}
      </main>
      <Footer />
    </div>
  )
}
