import { Outlet, createRootRoute } from '@tanstack/react-router'
import { Footer } from '../components/footer'
import { Header } from '../components/header'

export const Route = createRootRoute({ component: Layout })

function Layout() {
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
