# Restaurant booking system

A table booking site and staff dashboard for Vagar, a fictional restaurant in the
Algarve, Portugal. This is a portfolio project, and it is still being built.
See the [roadmap](docs/roadmap.md) for what is done and what comes next.

**Stack:** TypeScript, React, Vite, TanStack Router and Query, Tailwind CSS,
Hono, Drizzle and PostgreSQL.

## Run it locally

You need Node 26, pnpm, Docker and
[gitleaks](https://github.com/gitleaks/gitleaks#installing).

```sh
pnpm install
cp .env.example .env
pnpm db:up
pnpm db:setup
pnpm db:demo
pnpm dev
```

Then open http://localhost:5273. The staff dashboard is at `/painel`, with a demo
button. For a staff account of your own, set the `STAFF_` values in `.env` and run
`pnpm --filter server db:staff`.

To run the tests:

```sh
pnpm test
pnpm --filter e2e exec playwright install chromium
pnpm e2e
```

## Licence

[MIT](LICENSE) for the code. Photos and fonts have
[their own licences](docs/credits.md). Built with AI assistance (Claude Code).
