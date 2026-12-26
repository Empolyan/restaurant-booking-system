# Restaurant booking system

Portfolio project: a public booking site and a staff dashboard for Vagar, a
fictional restaurant in the Algarve, Portugal. MIT licensed. Runs only on free tiers.

Progress and next steps: `docs/roadmap.md`. Read it at the start of a session
and update it when a phase or task is done.

## Stack

- pnpm monorepo, TypeScript 6, Node 26
- `apps/server`: Hono 4 + OpenAPI, Zod 4, Drizzle ORM, better-auth
- `apps/web`: React 19, Vite 8, TanStack Router and Query, Tailwind CSS 4,
  React Aria Components, Lingui, Motion
- PostgreSQL 18: Docker Compose locally, Neon in production
- Hosted on Vercel, site and API on the same domain

Do not add or swap a core dependency without asking. Check the official docs
for the installed version before using an API.

## Commands

Use Node 26 (`fnm use`) and copy `.env.example` to `.env` once. gitleaks must
be installed for the Git hooks. `.env` also sets the ports, so that two copies of
the project can run side by side.

- `pnpm db:up` / `pnpm db:down`: start or stop local PostgreSQL (port 55433)
- `pnpm db:setup`: apply migrations and add the restaurant's tables, safe to repeat
- `pnpm db:demo`: replace the invented bookings with new ones around today, and create
  the demo account
- `pnpm --filter server db:staff`: create or update the staff account from `.env`
- `pnpm --filter server db:generate`: create a migration after a schema change
- `pnpm dev`: site on http://localhost:5273, API on port 8887
- `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`
- `pnpm e2e`: Playwright, starts the app if it is not running
- `pnpm api:types`: regenerate `openapi.json` and the site's API types
- `pnpm --filter web i18n`: collect UI text into `apps/web/src/locales`, with one
  catalog for the site and one for the dashboard

## Booking rules

- The database guarantees that active bookings never overlap on a table, with a
  partial `EXCLUDE USING gist` constraint. Never replace it with an
  application-level check.
- Time ranges are half-open: start included, end excluded.
- Store instants as `timestamptz`. The restaurant's timezone is `Europe/Lisbon`.
- Opening hours, durations and limits live in `apps/server/src/config.ts`.
- Any write that puts a booking on a table locks that row of `tables` first, or
  simultaneous writes can deadlock in the constraint check.
- Validate every input on the server.
- Every booking leaves the staff API through `staffView`, which hides the contacts of
  real visitors from the demo account.

## Code

- Code, comments, commits and docs in English. UI in pt-PT and en via Lingui,
  with no hard-coded UI text.
- Prefer the simplest thing that works. No abstractions for future features.
- Never edit generated API types by hand. Regenerate them.
- Schema changes go through a committed migration.

## Site and dashboard

- Public pages: `apps/web/src/routes/_site`, components in `src/components`.
- Staff dashboard: `apps/web/src/routes/painel*`, everything else in `src/staff`.
  It loads on its own, so never import from `src/staff` in the public site.

## UI

- Design tokens live in `apps/web/src/styles.css`. No one-off colours or sizes.
  See the shared pieces at `/estilo` while `pnpm dev` runs.
- Use React Aria Components for interactive elements.
- After a visual change, take Playwright screenshots at 390 px and 1440 px,
  look at them and fix what is off.
- WCAG AA: keyboard, contrast, visible focus, reduced motion.

## Online

- One Vercel project, set up in `vercel.json`: the site as static files, and the API as
  one function, `api/index.js`, which `pnpm build` compiles from `apps/server/src/vercel.ts`.
- Only `main` is deployed. The build also applies migrations and renews the demo data.
- Vercel holds `DATABASE_URL` (pooled), `DATABASE_URL_UNPOOLED` (for migrations),
  `BETTER_AUTH_SECRET` and `CRON_SECRET`. The address of the site comes from Vercel.
- The security headers are in `vercel.json` too. `pnpm dev` does not send them, so check
  the built site before relying on a new kind of script, image or connection.
- The site is at https://vagar-restaurante.vercel.app. `apps/web/index.html` repeats that address
  for shared links, and so does the README.
- Every night `/api/cron/reset` removes all bookings and invents new ones.

## Git

- One branch and one pull request per phase. Small commits, Conventional Commits.
- Merge only when CI is green. Never force push or rewrite `main`.
- This repository is public. Never publish secrets, personal data, local file
  paths or private notes, including in PRs, screenshots and CI logs.
- Stage files by name, never `git add .` or `git add -A`. Read the full diff
  before committing. Never bypass gitleaks with `--no-verify`.
- Anything prefixed `VITE_` is public. Secrets live only in environment
  variables.
- If a secret leaks, stop and tell the owner. Revoke it first, then clean up.

## Definition of done

1. Type check, lint, tests and build pass.
2. The change was tried in the running app.
3. Bug fixes and booking rules have a test.
4. `docs/roadmap.md` and this file are still correct.

## Out of scope

Payments, AI features, MCP, multiple restaurants, real email or SMS, waiting
list, drag and drop, mobile app.
