import { Trans, useLingui } from '@lingui/react/macro'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState, type SubmitEvent } from 'react'
import { Button } from 'react-aria-components'
import type { components } from '../api/schema'
import { TextField } from '../components/text-field'
import { api, read, sendNow } from './api'
import { useFailureText } from './failure-text'
import { clearNotices } from './notices'
import { actionStyle } from './style'

export type Role = components['schemas']['StaffMember']['role']

/**
 * The two ways in. Asks for everything again afterwards, which also opens the
 * screen behind. What was on it only stays for someone of the same role, because
 * the demo must not show what the team saw.
 */
export function SignIn({ lastRole }: { lastRole?: Role }) {
  const { t } = useLingui()
  const queryClient = useQueryClient()
  const failureText = useFailureText()
  const signIn = useMutation({
    ...sendNow,
    mutationFn: (credentials?: { email: string; password: string }) =>
      credentials
        ? read(api.POST('/api/auth/sign-in/email', { body: credentials }))
        : read(api.POST('/api/staff/demo')),
    onSuccess: ({ role }) => {
      if (role !== lastRole) {
        void queryClient.resetQueries({ queryKey: ['staff', 'day'] })
        clearNotices()
      }
      return queryClient.invalidateQueries({ queryKey: ['staff'] })
    },
  })
  const [missing, setMissing] = useState({ email: false, password: false })
  const asDemo = signIn.variables === undefined
  const problem = signIn.isError && (
    <p role="alert" className="font-medium text-danger">
      {failureText(signIn.error)}
    </p>
  )

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const fields = new FormData(form)
    const [email, password] = [String(fields.get('email')), String(fields.get('password'))]
    setMissing({ email: !email, password: !password })
    if (email && password) return signIn.mutate({ email, password })
    form.querySelector<HTMLElement>(`[name=${email ? 'password' : 'email'}]`)?.focus()
  }

  return (
    <div className="flex flex-col gap-10">
      <section className="flex flex-col items-start gap-4">
        <p className="text-lime-dim">
          <Trans>
            The demo is shared by every visitor and starts over every night. The contact details of
            people who book on the site stay hidden.
          </Trans>
        </p>
        <Button
          className={`${actionStyle()} !min-h-13 w-full`}
          isPending={signIn.isPending && asDemo}
          onPress={() => signIn.mutate(undefined)}
        >
          <Trans>Enter the demo</Trans>
        </Button>
        {asDemo && problem}
      </section>
      <form className="flex flex-col gap-4" noValidate onSubmit={submit}>
        <h2 className="font-sans text-base font-medium tracking-normal">
          <Trans>Or with a team account</Trans>
        </h2>
        <TextField
          name="email"
          type="email"
          label={t`Email`}
          autoComplete="username"
          validationBehavior="aria"
          isRequired
          error={missing.email ? t`Write the email of your account.` : undefined}
        />
        <TextField
          name="password"
          type="password"
          label={t`Password`}
          autoComplete="current-password"
          validationBehavior="aria"
          isRequired
          error={missing.password ? t`Write the password.` : undefined}
        />
        {!asDemo && problem}
        <Button
          type="submit"
          className={`${actionStyle('quiet')} !min-h-13 w-full`}
          isPending={signIn.isPending && !asDemo}
        >
          <Trans>Sign in</Trans>
        </Button>
      </form>
    </div>
  )
}
