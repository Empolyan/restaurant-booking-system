import { Trans, useLingui } from '@lingui/react/macro'
import { useQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { Button } from 'react-aria-components'
import { api } from '../api/client'
import { setLocale } from '../i18n'

export const Route = createFileRoute('/')({ component: Home })

function Home() {
  const { i18n, t } = useLingui()
  const health = useQuery({
    queryKey: ['health'],
    queryFn: async () => {
      const { data } = await api.GET('/api/health')
      if (!data) throw new Error('API unavailable')
      return data
    },
    retry: 1,
  })
  const other = i18n.locale === 'pt' ? 'en' : 'pt'

  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col items-start justify-center gap-6 p-6">
      <title>{t`Bookings`}</title>
      <h1 className="text-4xl font-bold">
        <Trans>A table in the Algarve</Trans>
      </h1>
      <p>
        <Trans>The booking site is being built.</Trans>
      </p>
      <p role="status">
        {health.isPending && <Trans>Checking the connection…</Trans>}
        {health.isError && <Trans>The server is not answering. Try again in a moment.</Trans>}
        {health.isSuccess && <Trans>Site, server and database are connected.</Trans>}
      </p>
      <Button
        lang={other === 'pt' ? 'pt-PT' : 'en'}
        onPress={() => setLocale(other)}
        className="cursor-pointer rounded bg-indigo px-4 py-3 text-lime outline-offset-4 outline-indigo focus-visible:outline-2"
      >
        {other === 'pt' ? 'Português' : 'English'}
      </Button>
    </main>
  )
}
