import { Trans, useLingui } from '@lingui/react/macro'
import { Link } from '@tanstack/react-router'
import { Button } from 'react-aria-components'
import { setLocale } from '../i18n'
import { buttonStyle } from './button'
import { Logo } from './logo'

const navLink = 'underline-offset-8 decoration-2 decoration-ochre hover:underline'

export function Header() {
  const { i18n, t } = useLingui()
  const other = i18n.locale === 'pt' ? 'en' : 'pt'

  return (
    <header className="sticky top-0 z-10 bg-indigo text-lime [--focus:var(--color-ochre)]">
      <a
        href="#content"
        className="absolute left-4 -top-20 z-10 bg-ochre px-4 py-3 text-carob focus:top-3"
      >
        <Trans>Skip to content</Trans>
      </a>
      <div className="wrap flex h-18 items-center gap-6">
        <Link to="/" aria-label={t`Vagar, home page`} className="mr-auto">
          <Logo />
        </Link>
        <nav aria-label={t`Main`} className="hidden gap-8 md:flex">
          <Link to="/" hash="menu" className={navLink}>
            <Trans>Menu</Trans>
          </Link>
          <Link to="/" hash="house" className={navLink}>
            <Trans>The house</Trans>
          </Link>
          <Link to="/" hash="visit" className={navLink}>
            <Trans>Hours and contact</Trans>
          </Link>
        </nav>
        <Button
          onPress={() => setLocale(other)}
          lang={other === 'pt' ? 'pt-PT' : 'en'}
          aria-label={other === 'pt' ? 'PT, Português' : 'EN, English'}
          className="min-h-11 min-w-11 cursor-pointer font-semibold underline decoration-2 underline-offset-4 hover:decoration-ochre"
        >
          {other.toUpperCase()}
        </Button>
        <Link to="/reservar" className={buttonStyle('accent')}>
          <Trans>Book a table</Trans>
        </Link>
      </div>
    </header>
  )
}
