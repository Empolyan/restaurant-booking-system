import { Outlet, createRootRoute } from '@tanstack/react-router'
import { NotFound } from '../components/not-found'

export const Route = createRootRoute({ component: Outlet, notFoundComponent: NotFound })
