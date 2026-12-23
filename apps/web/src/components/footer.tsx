import { Trans } from '@lingui/react/macro'
import { repositoryUrl } from '../lib/restaurant'
import { MotionToggle } from './motion-toggle'

export function Footer() {
  return (
    <footer className="wrap mt-auto flex flex-wrap items-center justify-between gap-x-12 gap-y-3 py-8 text-[0.9375rem] text-lime-dim">
      <p>
        <Trans>Vagar is a fictional restaurant, made as a demonstration project.</Trans>
      </p>
      <a
        className="ml-auto underline decoration-lime-dim/50 underline-offset-4 transition-colors hover:text-lime"
        href={repositoryUrl}
      >
        <Trans>Source code on GitHub</Trans>
      </a>
      <MotionToggle className="-mr-3" />
    </footer>
  )
}
