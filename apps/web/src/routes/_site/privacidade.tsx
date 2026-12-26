import { Trans, useLingui } from '@lingui/react/macro'
import { createFileRoute } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { Beside } from '../../components/beside'
import { pot } from '../../film/scenes'
import { repositoryUrl } from '../../lib/restaurant'

export const Route = createFileRoute('/_site/privacidade')({ component: Privacy })

const scenes = [pot]

/** What `demo.ts`, `visitors.ts` and `view.ts` on the server do with the data of visitors. */
function Privacy() {
  const { t } = useLingui()
  return (
    <Beside scenes={scenes} active={0}>
      <title>{t`Privacy · Vagar`}</title>
      <meta name="description" content={t`What this demonstration keeps about its visitors, and for how long.`} />
      <h1 className="text-title">
        <Trans>Privacy</Trans>
      </h1>
      <p className="mt-6 max-w-[34ch] text-lead text-balance">
        <Trans>The restaurant does not exist. Please do not use real data.</Trans>
      </p>
      <div className="mt-14 flex max-w-[56ch] flex-col gap-10">
        <Part title={t`Your booking`}>
          <Trans>
            We keep what you write in the form, so that you can see and change your booking. Every
            night, all bookings are deleted.
          </Trans>
        </Part>
        <Part title={t`Who can see it`}>
          <Trans>
            Anyone can try the staff dashboard, and move or cancel bookings there. Yours shows
            your initials and the details of the table, such as the day, the time and the number of
            people. Your name, email, phone and notes stay hidden.
          </Trans>
        </Part>
        <Part title={t`Your connection`}>
          <Trans>
            To limit bookings and sign-in attempts, we keep a code made from your internet address, not
            the address itself. It is deleted after about two days.
          </Trans>
        </Part>
        <Part title={t`Your browser`}>
          <Trans>
            It remembers the language and how far you scrolled. The staff dashboard uses one cookie to
            keep you signed in. There are no ads and no visitor statistics.
          </Trans>
        </Part>
        <Part title={t`Where it is`}>
          <Trans>
            The site runs on Vercel and the bookings are kept by Neon, in Germany. Both may keep
            technical records of their own, such as internet addresses.
          </Trans>
        </Part>
        <Part title={t`Questions`}>
          <Trans>
            Ask on{' '}
            <a className="underline underline-offset-4 hover:text-lime" href={`${repositoryUrl}/issues`}>
              the project’s page on GitHub
            </a>
            . What you write there is public.
          </Trans>
        </Part>
      </div>
    </Beside>
  )
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="mb-3 text-3xl font-[300]">{title}</h2>
      <p className="text-lime-dim">{children}</p>
    </section>
  )
}
