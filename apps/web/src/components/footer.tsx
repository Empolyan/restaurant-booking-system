import { Trans } from '@lingui/react/macro'
import { Link } from '@tanstack/react-router'
import { repositoryUrl } from '../lib/restaurant'
import { MotionToggle } from './motion-toggle'

const link =
  'underline decoration-lime-dim/50 underline-offset-4 transition-colors hover:text-lime'

export function Footer() {
  return (
    <footer className="wrap mt-auto flex flex-wrap items-center justify-between gap-x-12 gap-y-3 py-8 text-[0.9375rem] text-lime-dim">
      <p>
        <Trans>Vagar is a fictional restaurant, made as a demonstration project.</Trans>
      </p>
      <div className="flex min-h-11 grow flex-wrap items-center gap-x-7 gap-y-3 md:grow-0">
        <Link to="/painel" className={link}>
          <Trans>Staff dashboard</Trans>
        </Link>
        <Link to="/privacidade" className={link}>
          <Trans>Privacy</Trans>
        </Link>
        <a className={link} href={repositoryUrl}>
          <Trans>Source code on GitHub</Trans>
        </a>
        <MotionToggle className="-mr-3 ml-auto" />
      </div>
    </footer>
  )
}
