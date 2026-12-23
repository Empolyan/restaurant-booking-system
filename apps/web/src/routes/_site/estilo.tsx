import { Trans, useLingui } from '@lingui/react/macro'
import { createFileRoute, notFound } from '@tanstack/react-router'
import { Button, RadioButton, RadioField, RadioGroup } from 'react-aria-components'
import { buttonStyle } from '../../components/button'
import { chipStyle } from '../../components/chip'
import { TextField } from '../../components/text-field'

/** Shows the shared building blocks side by side. Only exists in development. */
export const Route = createFileRoute('/_site/estilo')({
  beforeLoad: () => {
    if (!import.meta.env.DEV) throw notFound()
  },
  component: Style,
})

const colours = ['bg-lime', 'bg-lime-dim', 'bg-ochre', 'bg-carob-soft', 'bg-carob', 'bg-danger']

function Style() {
  const { t } = useLingui()
  return (
    <section className="wrap flex flex-col gap-12 pt-40 pb-16">
      <h1 className="text-title">
        <Trans>Building blocks</Trans>
      </h1>
      <div className="flex flex-wrap gap-4">
        <Button className={buttonStyle()}>
          <Trans>Book a table</Trans>
        </Button>
        <Button className={buttonStyle('quiet')}>
          <Trans>Book a table</Trans>
        </Button>
        <Button className={buttonStyle('quiet')}>
          <Trans>Try again</Trans>
        </Button>
        <Button className={buttonStyle()} isDisabled>
          <Trans>Unavailable</Trans>
        </Button>
      </div>
      <RadioGroup aria-label={t`What time?`} defaultValue="12:30" className="flex flex-wrap gap-2.5">
        {['12:00', '12:30', '13:00'].map((time) => (
          <RadioField key={time} value={time}>
            <RadioButton className={chipStyle}>{time}</RadioButton>
          </RadioField>
        ))}
      </RadioGroup>
      <div className="grid gap-8 md:grid-cols-2">
        <TextField label={t`Name`} hint={t`For the table, when you arrive.`} defaultValue="Ana Exemplo" />
        <TextField label={t`Email`} type="email" defaultValue="ana@" error={t`Check the address.`} />
      </div>
      <div className="flex">
        {colours.map((colour) => (
          <div key={colour} className={`h-24 flex-1 ${colour}`} />
        ))}
      </div>
    </section>
  )
}
