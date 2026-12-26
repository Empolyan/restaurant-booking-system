import { useLingui } from '@lingui/react/macro'
import { createFileRoute } from '@tanstack/react-router'
import { Story } from '../../components/story'

export const Route = createFileRoute('/_site/')({ component: Home })

function Home() {
  const { t } = useLingui()
  return (
    <>
      <title>{t`Vagar · Fish over charcoal, in the Algarve`}</title>
      <meta name="description" content={t`Fish over charcoal and slow clay pots, in a restaurant that does not exist. Book a table and try the staff dashboard.`} />
      <Story />
    </>
  )
}
