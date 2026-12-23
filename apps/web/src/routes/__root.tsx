import { Trans, useLingui } from '@lingui/react/macro'
import { Link, Outlet, createRootRoute, useLocation } from '@tanstack/react-router'
import { useEffect } from 'react'
import { buttonStyle } from '../components/button'
import { Footer } from '../components/footer'
import { Header } from '../components/header'

export const Route = createRootRoute({ component: Layout, notFoundComponent: NotFound })

function Layout() {
  const location = useLocation()

  // After a jump within the page, the keyboard goes on from there and not from the header.
  useEffect(() => {
    if (location.hash) document.getElementById(location.hash)?.focus({ preventScroll: true })
  }, [location])

  return (
    <div className="flex min-h-dvh flex-col">
      <Header />
      <main id="content" tabIndex={-1} className="outline-none">
        <Outlet />
      </main>
      <Footer />
    </div>
  )
}

function NotFound() {
  const { t } = useLingui()
  return (
    <section className="wrap flex flex-col items-start gap-6 pt-40 pb-20">
      <title>{t`Page not found · Vagar`}</title>
      <h1 className="text-title">
        <Trans>There is nothing on this table</Trans>
      </h1>
      <p className="max-w-prose text-lead">
        <Trans>The page does not exist, or it has moved.</Trans>
      </p>
      <Link to="/" className={buttonStyle('quiet')}>
        <Trans>Back to the opening page</Trans>
      </Link>
    </section>
  )
}
