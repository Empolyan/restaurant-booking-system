import { Trans, useLingui } from '@lingui/react/macro'
import { useQuery } from '@tanstack/react-query'
import { Link, getRouteApi, useRouter } from '@tanstack/react-router'
import { useEffect } from 'react'
import { sessionQuery } from './api'
import { LanguageButton } from './language-button'
import { EveningRoom } from './room-drawing'
import { SignIn } from './sign-in'

const route = getRouteApi('/painel/entrar')

export function SignInPage() {
  const { t } = useLingui()
  const { volta = '/painel' } = route.useSearch()
  const session = useQuery(sessionQuery)

  if (session.data) return <GoTo address={volta} />
  // A moment later either the form or the dashboard is there.
  if (session.isPending) return null
  return (
    <main className="wrap grid min-h-dvh grid-rows-[auto_1fr] lg:grid-cols-[23rem_1fr] lg:gap-x-[clamp(3rem,7vw,9rem)]">
      <title>{t`Sign in to the dashboard · Vagar`}</title>
      <div className="flex min-h-11 items-center justify-between pt-4 lg:col-span-2 lg:pt-6">
        <Link to="/" className="font-display text-[2rem] leading-none font-[420] tracking-[-0.02em]">
          Vagar
        </Link>
        <LanguageButton />
      </div>
      <div className="flex w-full max-w-md flex-col justify-center gap-6 self-center py-10">
        <div className="flex flex-col gap-3">
          <h1 className="text-[3.25rem] leading-none">
            <Trans>Have a good shift</Trans>
          </h1>
          <p className="text-lg">
            <Trans>The dashboard of the team: bookings, tables and the dining room.</Trans>
          </p>
        </div>
        <SignIn />
      </div>
      <div aria-hidden="true" className="hidden self-center opacity-85 lg:block">
        <EveningRoom />
      </div>
    </main>
  )
}

function GoTo({ address }: { address: string }) {
  const router = useRouter()
  useEffect(() => {
    void router.navigate({ href: address, replace: true })
  }, [router, address])
  return null
}
