import { Trans, useLingui } from '@lingui/react/macro'
import { Link } from '@tanstack/react-router'
import { buttonStyle } from './button'
import { SiteLayout } from './site-layout'

export function NotFound() {
  const { t } = useLingui()
  return (
    <SiteLayout>
      <section className="wrap flex flex-col items-start gap-6 pt-40 pb-20">
        <title>{t`Page not found · Vagar`}</title>
        <h1 className="text-title">
          <Trans>There is nothing on this table</Trans>
        </h1>
        <p className="max-w-prose text-lead">
          <Trans>The page does not exist, or it has moved.</Trans>
        </p>
        <Link to="/" className={buttonStyle('quiet')}>
          <Trans>Back to the opening page</Trans>
        </Link>
      </section>
    </SiteLayout>
  )
}
