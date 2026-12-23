import { Trans, useLingui } from '@lingui/react/macro'
import { Link, useLocation } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { Button } from 'react-aria-components'
import { setLocale } from '../i18n'
import { buttonStyle } from './button'

const navLink = 'py-2 text-lime-dim transition-colors duration-200 hover:text-lime'

export function Header() {
  const { i18n, t } = useLingui()
  const other = i18n.locale === 'pt' ? 'en' : 'pt'
  const path = useLocation({ select: (location) => location.pathname })
  const scrolled = useScrolledPast(0.06)
  const pastOpening = useScrolledPast(0.75)
  // The opening has its own booking button. After it, the one up here takes over.
  const offerBooking = path !== '/reservar' && (path !== '/' || pastOpening)

  return (
    <header className="fixed inset-x-0 top-0 z-20">
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-x-0 top-0 h-28 bg-linear-to-b from-night from-35% to-transparent transition-opacity duration-500 ${
          scrolled ? '' : 'opacity-0'
        }`}
      />
      <a
        href="#content"
        className="absolute -top-20 left-4 z-10 rounded-full bg-ochre px-5 py-3 text-carob focus:top-3"
      >
        <Trans>Skip to content</Trans>
      </a>
      <div className="wrap relative flex min-h-13 items-center gap-x-5 pt-4 lg:gap-x-9 lg:pt-6">
        <Link
          to="/"
          aria-label={t`Vagar, home page`}
          className="mr-auto font-display text-[2rem] leading-none font-[420] tracking-[-0.02em] md:mr-3 lg:text-4xl"
        >
          Vagar
        </Link>
        <nav aria-label={t`Main`} className="hidden gap-x-7 md:flex">
          <Link to="/" hash="menu" className={navLink}>
            <Trans>Menu</Trans>
          </Link>
          <Link to="/" hash="room" className={navLink}>
            <Trans>The room</Trans>
          </Link>
          <Link to="/" hash="visit" className={navLink}>
            <Trans>Hours</Trans>
          </Link>
        </nav>
        <Button
          onPress={() => setLocale(other)}
          lang={other === 'pt' ? 'pt-PT' : 'en'}
          className={`min-h-11 cursor-pointer ${navLink}`}
        >
          {other === 'pt' ? 'Português' : 'English'}
        </Button>
        <Link
          to="/reservar"
          className={`${buttonStyle()} !min-h-11 !px-5 transition-[opacity,visibility,background-color] duration-300 md:ml-auto ${
            offerBooking ? '' : 'invisible opacity-0 max-md:hidden'
          }`}
        >
          <Trans>Book a table</Trans>
        </Link>
      </div>
    </header>
  )
}

/** Whether the visitor has scrolled further than this share of the screen. */
function useScrolledPast(share: number) {
  const [past, setPast] = useState(false)
  useEffect(() => {
    const update = () => setPast(scrollY > innerHeight * share)
    update()
    addEventListener('scroll', update, { passive: true })
    return () => removeEventListener('scroll', update)
  }, [share])
  return past
}
