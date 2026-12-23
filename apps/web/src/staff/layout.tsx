import { Trans, useLingui } from '@lingui/react/macro'
import './i18n'

export function StaffLayout() {
  const { t } = useLingui()
  return (
    <main className="wrap flex min-h-dvh flex-col justify-center gap-4 py-20">
      <title>{t`Dashboard · Vagar`}</title>
      <h1 className="text-title">
        <Trans>The dashboard opens soon</Trans>
      </h1>
    </main>
  )
}
