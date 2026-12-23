import { Trans, useLingui } from '@lingui/react/macro'
import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { Button, Dialog, DialogTrigger, Heading, Modal, ModalOverlay } from 'react-aria-components'
import { intlLocale } from '../i18n'
import { cancelBooking, type Booking } from '../lib/booking'
import { longDay } from '../lib/dates'
import { buttonStyle } from './button'
import { useProblemText } from './problem'

interface Props {
  booking: Booking
  token: string
  onCancelled: (booking: Booking) => void
}

/** How long the dialog takes to fade, in milliseconds. */
const fade = 300

/** Asks first, because a cancelled booking does not come back. */
export function CancelBooking({ booking, token, onCancelled }: Props) {
  const { i18n } = useLingui()
  const problemText = useProblemText()
  const [open, setOpen] = useState(false)
  const mutation = useMutation({
    mutationFn: () => cancelBooking(token),
    networkMode: 'always',
    onSuccess: async (cancelled) => {
      // The page behind changes once the dialog is gone, not at the same time.
      setOpen(false)
      await new Promise((done) => setTimeout(done, fade))
      onCancelled(cancelled)
    },
  })
  const day = longDay(booking.date, intlLocale(i18n.locale))

  return (
    <DialogTrigger
      isOpen={open}
      onOpenChange={(open) => {
        mutation.reset()
        setOpen(open)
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
                  <Button autoFocus className={buttonStyle()} onPress={close}>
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
