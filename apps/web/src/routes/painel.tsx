import { createFileRoute, lazyRouteComponent } from '@tanstack/react-router'

/** The staff dashboard. Its code and texts only load here, not on the public site. */
export const Route = createFileRoute('/painel')({
  component: lazyRouteComponent(() => import('../staff/layout'), 'StaffLayout'),
})
