import { Trans, useLingui } from '@lingui/react/macro'
import { Link, createFileRoute } from '@tanstack/react-router'
import { buttonStyle } from '../../components/button'

export const Route = createFileRoute('/_site/reservar')({ component: Book })

function Book() {
  const { t } = useLingui()
  return (
    <section className="wrap flex flex-col items-start gap-6 pt-40 pb-20">
      <title>{t`Book a table · Vagar`}</title>
      <h1 className="text-title">
        <Trans>Online booking opens soon</Trans>
      </h1>
      <p className="max-w-prose">
        <Trans>This page is still being built.</Trans>
      </p>
      <Link to="/" className={buttonStyle('quiet')}>
        <Trans>Back to the opening page</Trans>
      </Link>
    </section>
  )
}
