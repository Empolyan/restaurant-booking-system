import { i18n } from '@lingui/core'
import { I18nProvider } from '@lingui/react'
import { QueryClientProvider } from '@tanstack/react-query'
import { RouterProvider, createRouter } from '@tanstack/react-router'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './i18n'
import { queryClient } from './lib/query-client'
import { routeTree } from './routeTree.gen'
import './styles.css'

// Without support for types the router ignores `types` below and would fade every change.
const canFade = CSS.supports('selector(:active-view-transition-type(page))')

const router = createRouter({
  routeTree,
  scrollRestoration: true,
  // A page starts to load when someone is about to press its link.
  defaultPreload: 'intent',
  // One page of the site fades into the next. Not for jumps within a page, which have a
  // change of their own, and never in the dashboard, which has to answer at once.
  defaultViewTransition: canFade && {
    types: ({ fromLocation, toLocation, pathChanged }) => {
      const inDashboard = [fromLocation, toLocation].some((place) =>
        place?.pathname.startsWith('/painel'),
      )
      const still = matchMedia('(prefers-reduced-motion: reduce)').matches
      return fromLocation && pathChanged && !inDashboard && !still ? ['page'] : false
    },
  },
})

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}

// A new version of the site replaces its files, and a page that was open still asks for the old ones.
window.addEventListener('vite:preloadError', (event) => {
  // Only when someone goes there. A page that is just loaded ahead can fail in silence, and
  // a reload would take away what is typed in this one.
  if (!router.state.isLoading) return
  const lastReload = Number(sessionStorage.getItem('reloaded'))
  if (Date.now() - lastReload < 60_000) return
  sessionStorage.setItem('reloaded', String(Date.now()))
  event.preventDefault()
  location.reload()
})

const root = document.getElementById('root')
if (!root) throw new Error('Missing #root element')

createRoot(root).render(
  <StrictMode>
    <I18nProvider i18n={i18n}>
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </I18nProvider>
  </StrictMode>,
)
