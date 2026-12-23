import { useLingui } from '@lingui/react/macro'
import { Outlet } from '@tanstack/react-router'
import { I18nProvider } from 'react-aria-components'
import { intlLocale } from '../i18n'
import './i18n'
import './staff.css'

export function StaffLayout() {
  const { i18n } = useLingui()
  return (
    <I18nProvider locale={intlLocale(i18n.locale)}>
      <Outlet />
    </I18nProvider>
  )
}
