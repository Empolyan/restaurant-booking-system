import { Trans, useLingui } from '@lingui/react/macro'
import { Link, createFileRoute } from '@tanstack/react-router'
import { buttonStyle } from '../components/button'

export const Route = createFileRoute('/reservar')({ component: Book })

function Book() {
  const { t } = useLingui()
  return (
    <section className="wrap flex flex-col items-start gap-6 py-20">
      <title>{t`Book a table · Vagar`}</title>
      <h1 className="text-title">
        <Trans>Online booking opens soon</Trans>
      </h1>
      <p className="max-w-prose">
        <Trans>This page is still being built. In the meantime, see what we are cooking.</Trans>
      </p>
      <Link to="/" hash="menu" className={buttonStyle()}>
        <Trans>See the menu</Trans>
      </Link>
    </section>
  )
}
