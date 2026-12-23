import { i18n } from '@lingui/core'
import { messages as en } from './locales/en.po'
import { messages as pt } from './locales/pt.po'

export type Locale = 'pt' | 'en'

const storageKey = 'locale'

i18n.load({ en, pt })

export function setLocale(locale: Locale) {
  i18n.activate(locale)
  document.documentElement.lang = locale === 'pt' ? 'pt-PT' : 'en'
  localStorage.setItem(storageKey, locale)
}

function initialLocale(): Locale {
  const saved = localStorage.getItem(storageKey)
  if (saved === 'pt' || saved === 'en') return saved
  return navigator.language.startsWith('pt') ? 'pt' : 'en'
}

setLocale(initialLocale())
