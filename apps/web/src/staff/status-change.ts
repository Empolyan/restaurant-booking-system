import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useLingui } from '@lingui/react/macro'
import { api } from '../api/client'
import { dayKey, dayQuery, read, type Booking, type Status } from './api'
import { useFailureText } from './failure-text'
import { notify } from './notices'

interface StatusChange {
  booking: Booking
  status: Status
  /** It takes back a change, which needs no way back itself. */
  isUndo?: boolean
}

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

  const change = useMutation({
    mutationFn: ({ booking: { id }, status }: StatusChange) =>
      read(api.POST('/api/staff/bookings/{id}/status', { params: { path: { id } }, body: { status } })),
    onMutate: async ({ booking, status }) => {
      // Only what is easy to take back shows before the answer.
      if (status === 'cancelled' || status === 'no_show') return
      const { queryKey } = dayQuery(booking.date)
      await queryClient.cancelQueries({ queryKey })
      const before = queryClient.getQueryData(queryKey)
      queryClient.setQueryData(
        queryKey,
        (day) =>
          day && {
            ...day,
            bookings: day.bookings.map((other) =>
              other.id === booking.id ? { ...other, status, allowedStatuses: [] } : other,
            ),
          },
      )
      return () => queryClient.setQueryData(queryKey, before)
    },
    onSuccess: ({ allowedStatuses }, { booking, status, isUndo }) =>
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
      }),
    onError: (error, _, takeBack) => {
      takeBack?.()
      notify({ text: failureText(error), isProblem: true })
    },
    onSettled: (_answer, _error, { booking }) =>
      queryClient.invalidateQueries({ queryKey: dayKey(booking.date) }),
  })
  return change
}
