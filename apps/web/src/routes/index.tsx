import { useLingui } from '@lingui/react/macro'
import { createFileRoute } from '@tanstack/react-router'
import { Bread } from '../components/bread'
import { Story } from '../components/story'
import { Visit } from '../components/visit'

export const Route = createFileRoute('/')({ component: Home })

function Home() {
  const { t } = useLingui()
  return (
    <>
      <title>{t`Vagar · Fish over charcoal, in the Algarve`}</title>
      <Story />
      <Bread />
      <Visit />
    </>
  )
}
