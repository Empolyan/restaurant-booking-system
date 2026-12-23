import { createFileRoute } from '@tanstack/react-router'
import { StaffLayout } from '../staff/layout'

/**
 * The staff dashboard. The router plugin moves the component and what it imports
 * to a file of its own, so visitors of the public site never download them.
 */
export const Route = createFileRoute('/painel')({ component: StaffLayout })
