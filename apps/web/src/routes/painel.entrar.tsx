import { createFileRoute } from '@tanstack/react-router'
import { readReturn } from '../staff/search'
import { SignInPage } from '../staff/sign-in-page'

export const Route = createFileRoute('/painel/entrar')({
  validateSearch: readReturn,
  component: SignInPage,
})
