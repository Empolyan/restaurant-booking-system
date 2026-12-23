import { intlLocale } from '../i18n'

export const euros = (amount: number, locale: string) =>
  new Intl.NumberFormat(intlLocale(locale), {
    style: 'currency',
    currency: 'EUR',
    maximumFractionDigits: 0,
  }).format(amount)
