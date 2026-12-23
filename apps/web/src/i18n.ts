import { i18n } from '@lingui/core'
import { messages as en } from './locales/site/en.po'
import { messages as pt } from './locales/site/pt.po'

export type Locale = 'pt' | 'en'

/** The full tag, for dates and prices. */
export const intlLocale = (locale: string) => (locale === 'pt' ? 'pt-PT' : 'en-GB')

const storageKey = 'locale'

i18n.load({ en, pt })

export function setLocale(locale: Locale) {
  i18n.activate(locale)
  document.documentElement.lang = locale === 'pt' ? 'pt-PT' : 'en'
  try {
    localStorage.setItem(storageKey, locale)
  } catch {
    // Storage can be blocked. The choice then lasts until the page reloads.
  }
}

function initialLocale(): Locale {
  try {
    const saved = localStorage.getItem(storageKey)
    if (saved === 'pt' || saved === 'en') return saved
  } catch {
    // Fall through to the browser language.
  }
  return navigator.language.startsWith('pt') ? 'pt' : 'en'
}

setLocale(initialLocale())
