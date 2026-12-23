import { Trans, useLingui } from '@lingui/react/macro'
import { Link } from '@tanstack/react-router'
import { Button } from 'react-aria-components'
import { setLocale } from '../i18n'

export function Header() {
  const { i18n, t } = useLingui()
  const other = i18n.locale === 'pt' ? 'en' : 'pt'

  return (
    <header className="absolute inset-x-0 top-0 z-10">
      <a
        href="#content"
        className="absolute -top-20 left-4 z-10 rounded-full bg-ochre px-5 py-3 text-carob focus:top-3"
      >
        <Trans>Skip to content</Trans>
      </a>
      <div className="wrap flex items-baseline gap-12 pt-5 lg:pt-8 upright:justify-between">
        <Link
          to="/"
          aria-label={t`Vagar, home page`}
          className="font-display text-[2rem] leading-none font-[420] tracking-[-0.02em] lg:text-4xl"
        >
          Vagar
        </Link>
        <Button
          onPress={() => setLocale(other)}
          lang={other === 'pt' ? 'pt-PT' : 'en'}
          className="-mr-3 min-h-11 cursor-pointer px-3 text-lime-dim transition-colors duration-200 hover:text-lime"
        >
          {other === 'pt' ? 'Português' : 'English'}
        </Button>
      </div>
    </header>
  )
}
