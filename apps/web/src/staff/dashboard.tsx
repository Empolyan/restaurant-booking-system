import { Trans } from '@lingui/react/macro'
import { useQuery } from '@tanstack/react-query'
import { Navigate, useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import { Dialog, Heading, Modal, ModalOverlay } from 'react-aria-components'
import { sessionQuery } from './api'
import { DayScreen } from './day-screen'
import { SignIn, type Role } from './sign-in'
import { Trouble } from './trouble'

/** Lets only signed-in people through. */
export function Dashboard() {
  const session = useQuery(sessionQuery)
  const router = useRouter()
  // Where someone wanted to go. Read once, because on the way out the address is already another.
  const [address] = useState(() => router.state.location.href)
  // Once inside, the screen stays while someone signs in again, so that no form loses its text.
  const [entered, setEntered] = useState<Role>()
  if (session.data && session.data.user.role !== entered) setEntered(session.data.user.role)

  if (entered) {
    return (
      <>
        {/* Another role starts anew, so that no open form shows what the team wrote. */}
        <DayScreen key={entered} />
        <SignInAgain isOpen={session.data === null} lastRole={entered} />
      </>
    )
  }
  if (session.isPending) return null
  if (session.isError) {
    return (
      <main className="wrap grid min-h-dvh content-center">
        <Trouble error={session.error} retry={() => void session.refetch()} />
      </main>
    )
  }
  return <Navigate to="/painel/entrar" search={{ volta: address }} replace />
}

function SignInAgain({ isOpen, lastRole }: { isOpen: boolean; lastRole: Role }) {
  return (
    <ModalOverlay
      isOpen={isOpen}
      isKeyboardDismissDisabled
      className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-night/85 p-5"
    >
      <Modal className="w-full max-w-md rounded-2xl border border-lime/20 bg-night p-6 sm:p-8">
        <Dialog className="flex flex-col gap-6 outline-none">
          <Heading slot="title" className="text-[2rem] leading-tight">
            <Trans>Your session has ended</Trans>
          </Heading>
          <SignIn lastRole={lastRole} />
        </Dialog>
      </Modal>
    </ModalOverlay>
  )
}
