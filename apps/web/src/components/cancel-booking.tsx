import { Trans, useLingui } from '@lingui/react/macro'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { Button, Dialog, DialogTrigger, Heading, Modal, ModalOverlay } from 'react-aria-components'
import { intlLocale } from '../i18n'
import { cancelBooking, getBooking, type Booking } from '../lib/booking'
import { longDay } from '../lib/dates'
import { buttonStyle } from './button'
import { useProblemText } from './problem'

interface Props {
  booking: Booking
  token: string
  /** Nothing is left to ask: it is cancelled, or, with a problem, it cannot be any more. */
  onDone: (booking: Booking, problem?: Error) => void
}

/** How long the dialog takes to fade, in milliseconds. */
const fade = 300
const cancelling = ['cancel-booking']

/** Asks first, because a cancelled booking does not come back. */
export function CancelBooking({ booking, token, onDone }: Props) {
  const { i18n } = useLingui()
  const problemText = useProblemText()
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  /** No answer came, and nobody could say either whether it is cancelled. */
  const isUnknown = useRef(false)
  // The page behind changes once the dialog is gone, not at the same time.
  const finish = async (now: Booking, problem?: Error) => {
    setOpen(false)
    await new Promise((done) => setTimeout(done, fade))
    onDone(now, problem)
  }
  const mutation = useMutation({
    mutationKey: cancelling,
    mutationFn: () => cancelBooking(token),
    networkMode: 'always',
    onSuccess: (cancelled) => finish(cancelled),
    // It may be cancelled already, for example when only the answer was lost.
    onError: async (problem) => {
      const now = await getBooking(token).catch(() => undefined)
      isUnknown.current = now === undefined
      if (now && !now.canChange) await finish(now, now.status === 'cancelled' ? undefined : problem)
    },
  })
  const day = longDay(booking.date, intlLocale(i18n.locale))

  return (
    <DialogTrigger
      isOpen={open}
      onOpenChange={(open) => {
        // The answer is given. Until it is through, nothing closes the dialog. Asked here
        // and not from the last render, which can be a moment old.
        if (queryClient.isMutating({ mutationKey: cancelling })) return
        mutation.reset()
        setOpen(open)
        if (isUnknown.current) void queryClient.resetQueries({ queryKey: ['booking', token] })
        isUnknown.current = false
      }}
    >
      <Button className="min-h-11 cursor-pointer text-lime-dim underline decoration-lime-dim/50 underline-offset-4 transition-colors duration-200 hover:text-lime">
        <Trans>Cancel the booking</Trans>
      </Button>
      <ModalOverlay
        isDismissable
        className="fixed inset-0 z-30 grid place-items-center overflow-y-auto bg-night/85 p-5 transition-opacity duration-300 ease-out data-entering:opacity-0 data-exiting:opacity-0 motion-reduce:duration-0"
      >
        <Modal className="w-full max-w-lg">
          <Dialog
            role="alertdialog"
            className="rounded-2xl border border-lime/20 bg-night p-7 outline-none sm:p-10"
          >
            {({ close }) => (
              <>
                <Heading slot="title" className="text-4xl">
                  <Trans>Cancel the booking?</Trans>
                </Heading>
                <p className="mt-5">
                  <Trans>
                    Your table on {day} at {booking.time} goes to someone else. This cannot be undone.
                  </Trans>
                </p>
                <div role="alert">
                  {mutation.error && (
                    <p className="mt-5 text-danger">{problemText(mutation.error)}</p>
                  )}
                </div>
                <div className="mt-8 flex flex-wrap gap-3">
                  <Button
                    autoFocus
                    className={buttonStyle()}
                    isDisabled={mutation.isPending}
                    onPress={close}
                  >
                    <Trans>Keep the table</Trans>
                  </Button>
                  <Button
                    className={buttonStyle('quiet')}
                    isPending={mutation.isPending}
                    onPress={() => mutation.mutate()}
                  >
                    <Trans>Yes, cancel</Trans>
                  </Button>
                </div>
              </>
            )}
          </Dialog>
        </Modal>
      </ModalOverlay>
    </DialogTrigger>
  )
}
