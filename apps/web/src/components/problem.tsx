import { Trans, useLingui } from '@lingui/react/macro'
import { onlineManager } from '@tanstack/react-query'
import { useSyncExternalStore } from 'react'
import { Button } from 'react-aria-components'
import { Problem } from '../lib/booking'
import { contact } from '../lib/restaurant'
import { buttonStyle } from './button'

/** What went wrong and what to do now, by the code of the API. */
export function useProblemText() {
  const { t } = useLingui()
  return (error: Error) => {
    switch (error instanceof Problem ? error.code : 'internal_error') {
      case 'unreachable':
        return t`We got no answer. Check your connection and try again.`
      case 'slot_unavailable':
        return t`Someone has just taken the last table at this time.`
      case 'invalid_time':
        return t`This time does not work for a party of this size. Choose another one.`
      case 'closed':
        return t`We are closed on this day. Choose another one.`
      case 'too_late':
        return t`It is too late to book this time. Choose a later one.`
      case 'too_far_ahead':
        return t`We do not take bookings that far ahead yet. Choose an earlier day.`
      case 'too_many_bookings':
        return t`This is a demonstration, so each internet connection can only make a few bookings a day. You can book again tomorrow.`
      case 'validation_error':
        return t`Something is missing or not quite right. Check the fields above.`
      case 'booking_not_found':
        return t`We cannot find this booking. Check that you have the whole link.`
      case 'booking_not_active':
        return t`This booking can no longer be changed.`
      case 'change_deadline_passed':
        return t`It is too late to change this online. Call us: ${contact.phone}.`
      default:
        return t`Something went wrong on our side. Try again in a moment.`
    }
  }
}

interface RetryProps {
  text: string
  onRetry: () => unknown
  isRetrying: boolean
}

/** Something did not load. */
export function Retry({ text, onRetry, isRetrying }: RetryProps) {
  return (
    <div role="alert" className="flex flex-col items-start gap-5">
      <p className="max-w-[44ch]">{text}</p>
      <Button className={buttonStyle('quiet')} isPending={isRetrying} onPress={onRetry}>
        <Trans>Try again</Trans>
      </Button>
    </div>
  )
}

/** Only there while the visitor has no connection. */
export function OfflineNote() {
  const online = useSyncExternalStore(
    (changed) => onlineManager.subscribe(changed),
    () => onlineManager.isOnline(),
  )
  return (
    <div role="status">
      {!online && (
        <p className="mb-10 max-w-[44ch] text-ochre-soft">
          <Trans>You are offline. What you have chosen stays here until you are back.</Trans>
        </p>
      )}
    </div>
  )
}
