import { createFileRoute } from '@tanstack/react-router'
import { Dashboard } from '../staff/dashboard'

/** What the address of the dashboard says. Without `dia`, it shows today, whatever day that is. */
export interface DashboardSearch {
  dia?: string
  vista?: 'linha' | 'sala'
  /** The moment that the floor plan shows, such as "20:30", instead of the present. */
  momento?: string
  /** The booking or the table whose details are open. */
  reserva?: number
  mesa?: number
  /** The form that is open. A new booking can come with its table and time. */
  form?: 'nova' | 'mudar'
  hora?: string
}

const isDate = (value: unknown) =>
  typeof value === 'string' && /^20\d{2}-\d{2}-\d{2}$/.test(value) && !isNaN(Date.parse(value))
const isTime = (value: unknown) => typeof value === 'string' && /^\d{2}:\d{2}$/.test(value)

/** Leaves out what makes no sense, so that an old or mistyped address still opens. */
function readSearch(search: Record<string, unknown>) {
  const valid: Record<keyof DashboardSearch, boolean> = {
    dia: isDate(search.dia),
    vista: search.vista === 'linha' || search.vista === 'sala',
    momento: isTime(search.momento),
    reserva: Number.isSafeInteger(search.reserva),
    mesa: Number.isSafeInteger(search.mesa),
    form: search.form === 'nova' || search.form === 'mudar',
    hora: isTime(search.hora),
  }
  const kept = Object.entries(search).filter(([name]) => valid[name as keyof DashboardSearch])
  return Object.fromEntries(kept) as DashboardSearch
}

export const Route = createFileRoute('/painel/')({
  validateSearch: readSearch,
  component: Dashboard,
})
