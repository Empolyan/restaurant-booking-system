# Roadmap

One branch and one pull request per phase. A phase is done when it was tried in
the running app, tests pass, this file is current and the code is merged.

## Phase 0: foundation

- [x] Repository connected, privacy checks on commit, push and CI
- [x] Project docs and agent definitions
- [x] Monorepo with API, site and local PostgreSQL
- [x] CI: secret scan, types, lint, tests, build, end-to-end
- [x] Simple page that talks to the API

## Phase 1: visual design

- [x] Restaurant name and fictional contact details
- [x] Design tokens, fonts, buttons and form fields
- [x] New opening approved by the owner
- [x] Rest of the home page: dishes, dining room, hours and contact
- [x] Licensed photos recorded in `docs/credits.md`
- [x] Owner approval (blocks the screens of phases 3 and 4)

## Phase 2: booking engine

- [x] Schema with the exclusion constraint and seed tables
- [x] Booking rules in one config module
- [x] Availability, including daylight saving changes
- [x] API to create, view, change and cancel a booking
- [x] Tests against real PostgreSQL, including simultaneous requests

## Phase 3: booking site

- [x] Menu with prices and allergens
- [x] Booking flow and confirmation with `.ics` file
- [x] Manage a booking through the private link
- [x] Portuguese and English

## Phase 4: staff dashboard

- [x] Login and demo access
- [x] Today, day timeline and floor plan
- [x] Create, change and cancel bookings, and update their status

## Phase 5: online

- [x] Ready for Vercel: one project, security headers, migrations in the build
- [x] Demo data, daily reset, masked contacts and booking limits
- [x] Review before going online: security, many visitors at once, design, privacy page
- [x] A rate limit for all of `/api` in the Vercel Firewall, 120 requests a minute for each address
- [x] Accounts, first deployment and a check of the live site
- [ ] The first nightly reset seen to run online

## Phase 6: showcase

- [x] README with screenshots, demo link and how double bookings are prevented
- [x] Icon, share image, page descriptions and a link to the dashboard
- [x] Final review of speed, accessibility and copy

## Decisions

- Local ports: site 5273, API 8887, PostgreSQL 55433.
- Git hooks are plain shell scripts in `.githooks`, so they add no dependency.
- The 60-day limit counts calendar days in Lisbon, and the whole last day can be
  booked. Both 2-hour limits include the exact moment.
- The private token travels in the `Authorization` header, never in an API URL,
  so it stays out of access logs.
- The visitor's browser makes that token and sends it with the booking. The same token
  never books twice, so trying again after a lost answer is safe.
- The private link is also the confirmation page, so a reload never books again.
- Anyone can enter the demo, so it shows visitors' bookings only with initials and refuses
  every contact field for them. Only bookings from the demo data are open.
- There is one staff account, made from environment variables. Nobody can sign up.
- Guests who stay past their time keep their table until someone marks that they left.
  Both the API and the dashboard follow this, because the constraint cannot know it.
- For a moment after a status change, a second press in the same place does nothing, so a
  double click never reaches the next booking.
- Site and API are one Vercel project with an `api` folder. Vercel's "Services", made for
  this, are still in beta, and their docs do not say how headers and cron jobs work there.
- Vercel skips a build only when it says that it is a preview. The first rule skipped whatever
  was not called production, and with no answer at all it also skipped the real site.
- The API is bundled before Vercel sees it. Its own compiler cannot follow the packages of
  a pnpm workspace and reported errors that are none.
- Invented bookings carry the moments when their guests come and go. Whoever opens a day
  brings them up to date, so the dashboard shows a believable evening at any time without
  a job that runs all day. A booking that someone touches stops following the clock.
- One address can make 10 new bookings a day. Only a keyed hash of the address is stored.
- Everything else is limited by the Vercel Firewall, which stops a flood before it costs
  anything. The Hobby plan has one such rule, and it is set in the dashboard, not in code.
- The graphics card prepares the fire without stopping the page. Waiting for it blocked the
  first third of a second or more.
- The site gives up on a request after 10 seconds, and then does not ask again by itself.
- A deployment failed once because the database did not answer within 5 seconds. Deployments
  and the nightly reset now try four times. The site had its own second try already.
- `/privacidade` says what is kept about visitors. Change it together with the code.
- The restaurant is called Vagar, Portuguese for taking your time.
- The first design, drawn as a house front, was rejected by the owner. The second is
  cinematic: dark, one large photo at a time, thin type and slow movement.
- `apps/web/src/film` shows photos on a canvas: fire moves, and one photo burns down
  into the next. A change starts after a little scrolling and always runs to its end,
  so the page never rests between two photos. Without WebGL the still photos fade.
- The whole home page is one such film of eight scenes, and the words of each fit on
  one screen. With reduced motion or on low screens the scenes are normal sections.
- Fonts: Ysabeau for titles, Hanken Grotesk for text, both bundled with the site.
- `/estilo` shows the shared buttons, fields and colours, only in development.
