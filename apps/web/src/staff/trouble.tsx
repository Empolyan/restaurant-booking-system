import { Trans } from '@lingui/react/macro'
import { Button } from 'react-aria-components'
import { useFailureText } from './failure-text'
import { actionStyle } from './style'

export function Trouble({ error, retry }: { error: unknown; retry: () => void }) {
  const failureText = useFailureText()
  return (
    <div role="alert" className="flex max-w-prose flex-col items-start gap-5 py-10">
      <p className="text-lg">{failureText(error)}</p>
      <Button className={actionStyle('quiet')} onPress={retry}>
        <Trans>Try again</Trans>
      </Button>
    </div>
  )
}
