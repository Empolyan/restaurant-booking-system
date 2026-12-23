import { createFileRoute } from '@tanstack/react-router'
import { Dashboard } from '../staff/dashboard'
import { readSearch } from '../staff/search'

export const Route = createFileRoute('/painel/')({
  validateSearch: readSearch,
  component: Dashboard,
})
