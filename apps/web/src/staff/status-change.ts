import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useLingui } from '@lingui/react/macro'
import { Failure, api, dayKey, dayQuery, read, sendNow, type Booking, type Status } from './api'
import { useFailureText } from './failure-text'
import { notify } from './notices'
import { lastPress } from './press-guard'

interface StatusChange {
  booking: Booking
  status: Status
  /** It takes back a change, which needs no way back itself. */
  isUndo?: boolean
}

const mutationKey = ['staff', 'status']

/** Gives a booking its next status, and offers the way back for as long as there is one. */
export function useStatusChange() {
  const { t } = useLingui()
  const queryClient = useQueryClient()
  const failureText = useFailureText()

  const said = ({ name }: Booking, status: Status) => {
    switch (status) {
      case 'seated':
        return t`${name} has arrived`
      case 'confirmed':
        return t`${name} is expected again`
      case 'completed':
        return t`${name} has left`
      case 'no_show':
        return t`${name} did not come`
      case 'cancelled':
        return t`Booking of ${name} cancelled`
    }
  }

  /** Shows a booking in another way, and leaves the others as they are by now. */
  const show = ({ id, date }: Booking, next: (booking: Booking) => Booking) =>
    queryClient.setQueryData(
      dayQuery(date).queryKey,
      (day) => day && { ...day, bookings: day.bookings.map((it) => (it.id === id ? next(it) : it)) },
    )

  const change = useMutation({
    ...sendNow,
    mutationKey,
    mutationFn: ({ booking: { id }, status }: StatusChange) =>
      read(api.POST('/api/staff/bookings/{id}/status', { params: { path: { id } }, body: { status } })),
    onMutate: async ({ booking, status }) => {
      const hold = lastPress()
      // Only what is easy to take back shows before the answer.
      if (status === 'cancelled' || status === 'no_show') return { hold }
      hold()
      await queryClient.cancelQueries({ queryKey: dayKey(booking.date) })
      show(booking, (shown) => ({ ...shown, status, allowedStatuses: [] }))
      return { hold, takeBack: () => show(booking, () => booking) }
    },
    onSuccess: ({ allowedStatuses }, { booking, status, isUndo }, { hold, takeBack }) => {
      if (!takeBack) hold()
      notify({
        text: said(booking, status),
        booking: booking.id,
        undo:
          !isUndo && allowedStatuses.includes(booking.status)
            ? () =>
                change.mutate({
                  booking: { ...booking, status },
                  status: booking.status,
                  isUndo: true,
                })
            : undefined,
      })
    },
    onError: (error, _, context) => {
      if (context?.takeBack) {
        context.hold()
        context.takeBack()
      }
      // Only going back to a table can meet other guests there.
      const isTaken = error instanceof Failure && error.code === 'table_taken'
      notify({
        text: isTaken ? t`Others have this table by now, so there is no way back.` : failureText(error),
        isProblem: true,
      })
    },
    onSettled: () => {
      // Asking while another change is under way would show that one as not made.
      if (queryClient.isMutating({ mutationKey }) > 1) return
      return queryClient.invalidateQueries({ queryKey: ['staff', 'day'] })
    },
  })
  return change
}
