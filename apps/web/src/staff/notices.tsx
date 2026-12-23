import { Trans, useLingui } from '@lingui/react/macro'
import {
  Button,
  UNSTABLE_Toast as Toast,
  UNSTABLE_ToastContent as ToastContent,
  UNSTABLE_ToastQueue as ToastQueue,
  UNSTABLE_ToastRegion as ToastRegion,
} from 'react-aria-components'
import { Icon } from './icon'
import { roundStyle } from './style'

interface Notice {
  text: string
  booking?: number
  isProblem?: boolean
  undo?: () => void
}

const queue = new ToastQueue<Notice>({ maxVisibleToasts: 1 })

/** Says what just happened. Only the latest counts, so it replaces the one before. */
export function notify(notice: Notice) {
  queue.clear()
  queue.add(notice, { timeout: 8000 })
}

/** For the next person at this screen, who may not be allowed to read the last message. */
export const clearNotices = () => queue.clear()

export function Notices() {
  const { t } = useLingui()
  return (
    <ToastRegion
      queue={queue}
      aria-label={t`Messages`}
      className="fixed inset-x-4 bottom-20 z-40 flex justify-center outline-none sm:bottom-6"
    >
      {({ toast }) => (
        <Toast
          toast={toast}
          data-booking={toast.content.booking}
          className={`flex min-h-13 items-center gap-2 rounded-full border bg-night py-1 pr-2 pl-6 shadow-xl shadow-black ${
            toast.content.isProblem ? 'border-danger text-danger' : 'border-lime/35'
          }`}
        >
          <ToastContent>{toast.content.text}</ToastContent>
          {toast.content.undo && (
            <Button
              onPress={() => {
                toast.content.undo?.()
                queue.close(toast.key)
              }}
              className="min-h-11 cursor-pointer rounded-full px-4 font-medium text-ochre transition-colors hover:text-ochre-soft"
            >
              <Trans>Undo</Trans>
            </Button>
          )}
          <Button slot="close" aria-label={t`Close`} className={roundStyle}>
            <Icon name="close" />
          </Button>
        </Toast>
      )}
    </ToastRegion>
  )
}
