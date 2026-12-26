import { Trans, useLingui } from '@lingui/react/macro'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { Button } from 'react-aria-components'
import type { DashboardSearch } from './search'
import { api, read, sendNow, sessionQuery } from './api'
import { useFailureText } from './failure-text'
import { Icon } from './icon'
import { LanguageButton } from './language-button'
import { PanelLink, dashboardRoute, usePanel } from './navigation'
import { clearNotices, notify } from './notices'
import { plainStyle } from './style'

type View = DashboardSearch['vista']

/** Leads to the same day, with the same panel, seen another way. */
function ViewLink({ view, name, isCurrent }: { view: View; name: string; isCurrent?: boolean }) {
  const { isOpen } = usePanel()
  return (
    <Link
      to="/painel"
      search={(now) => ({ ...now, vista: view })}
      state={(now) => now}
      // With a panel open, going back closes it and does not walk through the views.
      replace={isOpen}
      resetScroll={false}
      activeOptions={{ explicitUndefined: true }}
      aria-current={isCurrent ? 'page' : undefined}
      className={`${plainStyle} decoration-1 underline-offset-8 aria-[current=page]:text-lime aria-[current=page]:underline`}
    >
      {name}
    </Link>
  )
}

export function TopBar() {
  const { t } = useLingui()
  const { data: session } = useQuery(sessionQuery)
  return (
    <header className="flex min-h-11 items-center gap-x-6 pt-3 sm:pt-4">
      <Link
        to="/painel"
        aria-label={t`Vagar, today`}
        className="mr-auto font-display text-[2rem] leading-none font-[420] tracking-[-0.02em] sm:mr-4"
      >
        Vagar
      </Link>
      <nav aria-label={t`Views of the day`} className="mr-auto hidden gap-x-6 sm:flex">
        <ViewLink view={undefined} name={t`List`} />
        <ViewLink view="linha" name={t`Timeline`} />
        <ViewLink view="sala" name={t`Room`} />
      </nav>
      <LanguageButton />
      <span className="hidden text-lime-dim md:inline">{session?.user.name}</span>
      <SignOutButton />
    </header>
  )
}

function SignOutButton() {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const failureText = useFailureText()
  const signOut = useMutation({
    ...sendNow,
    mutationFn: () => read(api.POST('/api/auth/sign-out')),
    onSuccess: async () => {
      queryClient.removeQueries({ queryKey: ['staff'] })
      clearNotices()
      await navigate({ to: '/painel/entrar' })
    },
    // Whoever walks away has to know that the dashboard is still open.
    onError: (error) => notify({ text: failureText(error), isProblem: true }),
  })
  return (
    <Button className={plainStyle} isPending={signOut.isPending} onPress={() => signOut.mutate()}>
      <Trans>Sign out</Trans>
    </Button>
  )
}

/** The same at the thumb, on phones. */
export function ViewBar() {
  const { t } = useLingui()
  const { vista } = dashboardRoute.useSearch()
  return (
    <nav
      aria-label={t`Views of the day`}
      className="fixed inset-x-0 bottom-0 z-20 flex items-center gap-x-[clamp(1rem,6vw,1.5rem)] border-t border-lime/15 bg-night px-5 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:hidden"
    >
      {/* Phones show the list in place of the timeline. */}
      <ViewLink view={undefined} name={t`List`} isCurrent={vista === 'linha'} />
      <ViewLink view="sala" name={t`Room`} />
      <PanelLink panel={{ form: 'nova' }} className="ml-auto inline-flex min-h-11 items-center gap-2 rounded-full bg-ochre px-4 font-medium whitespace-nowrap text-carob">
        <Icon name="plus" />
        <Trans>New booking</Trans>
      </PanelLink>
    </nav>
  )
}
