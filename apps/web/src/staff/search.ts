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

function isDate(value: unknown) {
  if (typeof value !== 'string' || !/^20\d{2}-\d{2}-\d{2}$/.test(value)) return false
  const parsed = Date.parse(value)
  // Some browsers read 30 February as a day in March.
  return !isNaN(parsed) && new Date(parsed).toISOString().startsWith(value)
}
const isTime = (value: unknown) =>
  typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value)

/**
 * Drops what makes no sense, so that an old or mistyped address still opens.
 * It says `undefined` for that, because the router adds back what is missing.
 */
export function readSearch(search: Record<string, unknown>): DashboardSearch {
  const valid: Record<keyof DashboardSearch, boolean> = {
    dia: isDate(search.dia),
    vista: search.vista === 'linha' || search.vista === 'sala',
    momento: isTime(search.momento),
    reserva: Number.isSafeInteger(search.reserva),
    mesa: Number.isSafeInteger(search.mesa),
    form: search.form === 'nova' || search.form === 'mudar',
    hora: isTime(search.hora),
  }
  return Object.fromEntries(
    Object.entries(valid).map(([name, isValid]) => [name, isValid ? search[name] : undefined]),
  )
}

/** Where to go after signing in: only the dashboard, so that a link cannot send anyone elsewhere. */
export const readReturn = ({ volta }: Record<string, unknown>): { volta?: string } => ({
  volta: typeof volta === 'string' && /^\/painel(\?|$)/.test(volta) ? volta : undefined,
})
