import { Trans, useLingui } from '@lingui/react/macro'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import type { SubmitEvent } from 'react'
import { Button } from 'react-aria-components'
import { api } from '../api/client'
import { TextField } from '../components/text-field'
import { read } from './api'
import { useFailureText } from './failure-text'
import { actionStyle } from './style'

/** The two ways in. Asks for everything again afterwards, which also opens the screen behind. */
export function SignIn() {
  const { t } = useLingui()
  const queryClient = useQueryClient()
  const failureText = useFailureText()
  const signIn = useMutation({
    mutationFn: (credentials?: { email: string; password: string }) =>
      credentials
        ? read(api.POST('/api/auth/sign-in/email', { body: credentials }))
        : read(api.POST('/api/staff/demo')),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['staff'] }),
  })
  const asDemo = signIn.variables === undefined
  const problem = signIn.isError && (
    <p role="alert" className="font-medium text-danger">
      {failureText(signIn.error)}
    </p>
  )

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    signIn.mutate({ email: String(fields.get('email')), password: String(fields.get('password')) })
  }

  return (
    <div className="flex flex-col gap-10">
      <section className="flex flex-col items-start gap-4">
        <p className="text-lime-dim">
          <Trans>
            The demo is shared by every visitor and starts over regularly. The contact details of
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
      <form className="flex flex-col gap-4" onSubmit={submit}>
        <h2 className="font-sans text-base font-medium tracking-normal">
          <Trans>Or with a team account</Trans>
        </h2>
        <TextField name="email" type="email" label={t`Email`} autoComplete="username" isRequired />
        <TextField
          name="password"
          type="password"
          label={t`Password`}
          autoComplete="current-password"
          isRequired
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
