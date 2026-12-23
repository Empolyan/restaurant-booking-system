import { useLingui } from '@lingui/react/macro'
import { Failure } from './api'

/** What went wrong, in words that say what to do next. */
export function useFailureText() {
  const { t } = useLingui()
  return (error: unknown) => {
    switch (error instanceof Failure ? error.code : undefined) {
      case 'unreachable':
        return t`No connection to the restaurant's system. Check the network and try again.`
      case 'no_answer':
        return t`The system took too long to answer. See whether it worked before you try again.`
      case 'not_signed_in':
        return t`Your session has ended. Sign in again.`
      case 'wrong_credentials':
        return t`The email or the password is not right.`
      case 'too_many_requests':
        return t`Too many attempts. Wait a minute and try again.`
      case 'too_many_bookings':
        return t`The demo takes only a few new bookings a day from each internet connection. Everything else still works.`
      case 'demo_unavailable':
        return t`The demo is not available right now.`
      case 'contact_hidden':
        return t`The demo cannot change the contact details of real visitors.`
      case 'booking_not_found':
        return t`This booking no longer exists.`
      case 'slot_unavailable':
        return t`Every table is taken at this time.`
      case 'table_taken':
        return t`This table is taken at this time. Choose another.`
      case 'table_too_small':
        return t`This table is too small for so many people.`
      case 'booking_not_active':
        return t`This booking is closed and cannot be changed.`
      case 'status_not_allowed':
        return t`Someone else has updated this booking. What you see now is up to date.`
      case 'invalid_time':
        return t`A stay of this length does not fit at this time.`
      case 'closed':
        return t`The restaurant is closed on this day.`
      case 'too_late':
        return t`This time has already passed.`
      case 'validation_error':
        return t`Some fields are not filled in correctly.`
      default:
        return t`Something went wrong. Try again.`
    }
  }
}
