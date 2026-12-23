import { Link, getRouteApi, useLocation, useRouter, type LinkProps } from '@tanstack/react-router'
import type { AnchorHTMLAttributes } from 'react'
import type { DashboardSearch } from '../routes/painel.index'

declare module '@tanstack/react-router' {
  interface HistoryState {
    /** What the screen showed before a panel opened on it. Going back leads there. */
    behind?: Pick<DashboardSearch, 'vista' | 'momento'>
  }
}

export const dashboardRoute = getRouteApi('/painel/')

type PanelSearch = Pick<DashboardSearch, 'reserva' | 'mesa' | 'form' | 'hora'>

/** The day and the view stay, and only the panel changes. */
const withPanel =
  (panel: PanelSearch) =>
  ({ dia, vista, momento }: DashboardSearch): DashboardSearch => ({ dia, vista, momento, ...panel })

const isPanelOpen = ({ reserva, mesa, form }: DashboardSearch) =>
  reserva !== undefined || mesa !== undefined || form !== undefined

export function usePanel() {
  const router = useRouter()
  const search = dashboardRoute.useSearch()
  const behind = useLocation({ select: ({ state }) => state.behind })
  const isOpen = isPanelOpen(search)
  const { vista, momento } = search

  /** From one panel to the next the history does not grow, so going back always closes it. */
  const target = (panel: PanelSearch) => ({
    to: '/painel' as const,
    search: withPanel(panel),
    replace: isOpen,
    state: { behind: isOpen ? behind : { vista, momento } },
    resetScroll: false,
  })

  return {
    isOpen,
    target,
    close() {
      if (behind && behind.vista === vista && behind.momento === momento) router.history.back()
      else void router.navigate({ ...target({}), replace: true, state: {} })
    },
  }
}

interface PanelLinkProps extends AnchorHTMLAttributes<HTMLAnchorElement> {
  panel: PanelSearch
}

/** Opens the details of a booking or a table, or a form, next to what is on screen. */
export function PanelLink({ panel, ...props }: PanelLinkProps) {
  const { target } = usePanel()
  return <Link {...props} {...(target(panel) as LinkProps)} />
}
