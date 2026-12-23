import { Trans } from '@lingui/react/macro'
import { repositoryUrl } from '../lib/restaurant'
import { Logo } from './logo'
import { Roofline } from './roofline'

export function Footer() {
  return (
    <footer className="mt-auto [--focus:var(--color-ochre)]">
      <Roofline theme="dark" />
      <div className="bg-carob text-lime">
        <div className="wrap flex flex-col items-start gap-8 pt-8 pb-12 md:flex-row md:items-end md:justify-between">
          <Logo />
          <p className="max-w-md">
            <Trans>
              Vagar does not exist. It is a demonstration project, and the address, phone number and
              email are made up.
            </Trans>
          </p>
          <a className="underline underline-offset-4" href={repositoryUrl}>
            <Trans>Source code on GitHub</Trans>
          </a>
        </div>
      </div>
    </footer>
  )
}
