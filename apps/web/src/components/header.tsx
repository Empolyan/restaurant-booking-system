import { Trans, useLingui } from '@lingui/react/macro'
import { Link, useLocation } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { Button, Dialog, DialogTrigger, Modal, ModalOverlay } from 'react-aria-components'
import { setLocale } from '../i18n'
import { goTo } from '../lib/focus'
import { buttonStyle } from './button'

const quietLink = 'text-lime-dim transition-colors duration-200 hover:text-lime'

/** Where the navigation leads: the menu, and two parts of the home page by their id. */
function useDestinations() {
  const { t } = useLingui()
  return [
    { to: '/ementa', name: t`Menu` },
    { to: '/', hash: 'room', name: t`The room` },
    { to: '/', hash: 'visit', name: t`Hours` },
  ] as const
}

export function Header() {
  const { t } = useLingui()
  const destinations = useDestinations()
  const path = useLocation({ select: (location) => location.pathname })
  const scrolled = useScrolledPast(0.06)
  const pastOpening = useScrolledPast(0.24)
  // The opening has its own booking button. After it, the one up here takes over.
  const offerBooking = path !== '/reservar' && (path !== '/' || pastOpening)

  return (
    <header className="fixed inset-x-0 top-0 z-20">
      <div
        aria-hidden="true"
        // On the home page only photos pass behind it, on the others also words.
        className={`pointer-events-none absolute inset-x-0 top-0 h-28 bg-linear-to-b from-night to-transparent transition-opacity duration-500 ${
          path === '/' ? 'from-35%' : 'from-70%'
        } ${scrolled ? '' : 'opacity-0'}`}
      />
      <a
        href="#content"
        // Without following it, because the fragment of a private link is its token.
        onClick={(event) => {
          event.preventDefault()
          document.getElementById('content')?.scrollIntoView()
          goTo('content')
        }}
        className="absolute -top-20 left-4 z-10 rounded-full bg-ochre px-5 py-3 text-carob focus:top-3"
      >
        <Trans>Skip to content</Trans>
      </a>
      <div className="wrap relative flex min-h-13 items-center gap-x-2 pt-4 md:gap-x-7 lg:pt-6">
        <Link
          to="/"
          aria-label={t`Vagar, home page`}
          className="mr-auto font-display text-[2rem] leading-none font-[420] tracking-[-0.02em] md:mr-3 lg:text-4xl"
        >
          Vagar
        </Link>
        <nav aria-label={t`Main`} className="hidden gap-x-7 md:flex">
          {destinations.map(({ name, ...destination }) => (
            <Link
              key={name}
              {...destination}
              activeOptions={{ includeHash: true }}
              className={`py-2 ${quietLink} aria-[current=page]:text-lime`}
            >
              {name}
            </Link>
          ))}
        </nav>
        <LanguageButton className="hidden md:block" />
        <Link
          to="/reservar"
          className={`${buttonStyle()} !min-h-11 !px-5 transition-[opacity,visibility,background-color] duration-300 md:ml-auto ${
            offerBooking ? '' : 'invisible opacity-0 max-md:hidden'
          }`}
        >
          <Trans>Book a table</Trans>
        </Link>
        <PhoneMenu />
      </div>
    </header>
  )
}

function LanguageButton({ className, onPress }: { className: string; onPress?: () => void }) {
  const { i18n } = useLingui()
  const other = i18n.locale === 'pt' ? 'en' : 'pt'
  return (
    <Button
      onPress={() => {
        setLocale(other)
        onPress?.()
      }}
      lang={other === 'pt' ? 'pt-PT' : 'en'}
      className={`min-h-11 cursor-pointer ${quietLink} ${className}`}
    >
      {other === 'pt' ? 'Português' : 'English'}
    </Button>
  )
}

function PhoneMenu() {
  const { t } = useLingui()
  const destinations = useDestinations()
  // It belongs to the page on which it was opened, also when the browser goes back.
  const location = useLocation()
  const [openOn, setOpenOn] = useState<typeof location>()
  return (
    <DialogTrigger
      isOpen={openOn === location}
      onOpenChange={(open) => setOpenOn(open ? location : undefined)}
    >
      <Button
        aria-label={t`Open the navigation`}
        className="-mr-2.5 grid size-11 cursor-pointer place-items-center md:hidden"
      >
        <Lines path="M2 8h20M2 16h20" />
      </Button>
      <ModalOverlay
        isDismissable
        className="fixed inset-0 z-30 bg-night transition-opacity duration-300 ease-out data-entering:opacity-0 data-exiting:opacity-0 motion-reduce:duration-0"
      >
        <Modal className="h-full overflow-y-auto">
          <Dialog
            aria-label={t`Navigation`}
            className="wrap flex min-h-full flex-col pt-4 pb-10 outline-none"
          >
            {({ close }) => (
              <>
                <Button
                  slot="close"
                  aria-label={t`Close the navigation`}
                  className="-mr-2.5 ml-auto grid size-11 cursor-pointer place-items-center"
                >
                  <Lines path="M4.5 4.5l15 15M19.5 4.5l-15 15" />
                </Button>
                <nav className="my-auto flex flex-col gap-3 py-8">
                  {destinations.map(({ name, ...destination }) => (
                    <Link
                      key={name}
                      {...destination}
                      activeOptions={{ includeHash: true }}
                      onClick={close}
                      className="py-1 font-display text-title font-[260] tracking-[-0.03em]"
                    >
                      {name}
                    </Link>
                  ))}
                </nav>
                <LanguageButton className="self-start text-lead" onPress={close} />
              </>
            )}
          </Dialog>
        </Modal>
      </ModalOverlay>
    </DialogTrigger>
  )
}

function Lines({ path }: { path: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="size-6"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
    >
      <path d={path} />
    </svg>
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
