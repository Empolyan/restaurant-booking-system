# Vagar, a restaurant booking system

A booking site and a staff dashboard for a restaurant that does not exist, in the
Algarve, Portugal. You can try both online, without an account.

**[Open the site](https://vagar-restaurante.vercel.app)** ·
**[Open the staff dashboard](https://vagar-restaurante.vercel.app/painel)** and press
"Enter the demo"

![Opening page: mackerel over glowing charcoal, and a button to book a table](docs/images/home.jpg)

## What you can try

- **Book a table.** Choose people, day and time. You see only times that are free. At the
  end you get a calendar file and a private link to change or cancel.
- **Run the restaurant.** Follow the day as a list, a timeline or a floor plan. Seat
  guests, move a booking to another table, or enter one for someone who called.
- **Switch the language.** Everything is in Portuguese and English.

Every night the demo deletes all bookings and invents new ones.

| Booking | Timeline |
|---|---|
| ![Booking form with people, day and time](docs/images/booking.jpg) | ![A day with one row for each table](docs/images/timeline.jpg) |

![Floor plan at 20:30, with the taken tables lit](docs/images/room.jpg)

## How it prevents double bookings

Two people can ask for the last table in the same second. An application that first looks
for a free table and then writes the booking can give it to both.

Here PostgreSQL refuses the second one, with an exclusion constraint:

```sql
EXCLUDE USING gist (
  table_id WITH =,
  tstzrange(starts_at, ends_at, '[)') WITH &&
) WHERE (status IN ('confirmed', 'seated'))
```

No two active bookings on a table can overlap. The range includes the start and excludes
the end, so one party can sit down at the minute the other leaves.

When PostgreSQL refuses a booking, the server tries the next free table. When none is
left, it answers with the nearest free times. The
[tests](apps/server/test/concurrency.test.ts) send many requests at once to a real
PostgreSQL and check that exactly one gets the last table.

A second case is the lost answer: you press the button, the connection drops, and you
press again. The browser makes a secret token for each booking attempt and sends it along,
so the server recognises the second request and returns the first booking.

## More decisions

- **Time zones.** Bookings are stored as instants, and the rules use the clock in Lisbon.
  Tests cover both days on which the clocks change.
- **Private links.** The link holds the only copy of its token. The database keeps a hash,
  and the token never appears in the address of a request.
- **A demo open to all.** The dashboard shows real visitors as initials and hides their
  contacts. The [privacy page](https://vagar-restaurante.vercel.app/privacidade) says what
  the project keeps.
- **Accessibility.** You can book with the keyboard alone. axe checks the main screens in
  the end-to-end tests, and visitors can stop everything that moves.

The [roadmap](docs/roadmap.md) lists the other decisions and the reasons for them.

## Stack

- **Site:** React 19, Vite, TanStack Router and Query, Tailwind CSS, React Aria
  Components, Lingui, and WebGL for the fire
- **API:** Hono with OpenAPI, Zod, Drizzle ORM, better-auth
- **Database:** PostgreSQL 18, in Docker locally and on Neon online
- **Tests:** Vitest, Playwright and axe, on every pull request
- **Hosting:** Vercel, with the site and the API on one domain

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

## Possible next steps

Confirmation emails, a waiting list, and joining tables for large parties.

## Licence

[MIT](LICENSE) for the code. Photos and fonts have
[their own licences](docs/credits.md). Built with AI assistance (Claude Code).
