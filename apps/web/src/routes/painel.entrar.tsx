import { createFileRoute } from '@tanstack/react-router'
import { SignInPage } from '../staff/sign-in-page'

export const Route = createFileRoute('/painel/entrar')({
  // Only addresses of the dashboard, so that a link cannot send anyone elsewhere.
  validateSearch: ({ volta }: Record<string, unknown>): { volta?: string } =>
    typeof volta === 'string' && /^\/painel(\?|$)/.test(volta) ? { volta } : {},
  component: SignInPage,
})
