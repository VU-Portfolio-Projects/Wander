# Wander

Plan a trip by dragging places into days. Wander turns each day into a timetable:

- when you leave
- how long each ride takes
- when you'll wait for a gate to open
- which places are closed by the time you get there

It also keeps a running budget for the whole trip.

**Live demo:** <https://wander-jaipur.vercel.app>

![The editor on a laptop](docs/images/editor-desktop-light.png)

| Phone: one day at a time | Phone, dark: map | Read-only share link |
|---|---|---|
| ![Plan tab on a phone](docs/images/editor-phone-light.png) | ![Map tab in dark mode](docs/images/map-phone-dark.png) | ![Share page](docs/images/share-phone-light.png) |

## What it does

- **Drag places into days**, reorder them, or move them between days.
  - Every action also has a non-drag version: an **Add** control on each place, and a menu on each stop with **Move
    earlier**, **Move later**, **Move to day N** and **Remove**.
  - Keyboard drag works too, with spoken announcements for screen readers.
- **Each day is drawn to scale.**
  - A stop's height is how long you'll spend there, and the gaps are the rides between stops.
  - Waits for opening time are hatched.
- **Opening hours checked against the actual date.** Wander flags:
  - places closed on that weekday (Bapu Bazaar on Sundays)
  - places that close before you arrive or during your visit
  - split hours (Birla Mandir closes from noon to 3 pm)

  A trip-level chip counts the problems and jumps to the first one.
- **Reorder** finds the order that gets you back to the hotel earliest without creating opening-hours problems. You can
  undo it, and Ctrl/Cmd+Z undoes any change.
- **Budget**: entry fees and meals for everyone travelling, plus estimated auto and cab fares, against a budget you set.
- **Map** with numbered stops in each day's colour. You can show or hide each day.
- **Saves as you go.** Each save carries a version number, so two tabs can't silently overwrite each other. You choose
  "Use their version" or "Keep mine".
- **Your own copy, two links.**
  - Every visitor who starts the demo gets their own trip.
  - The page's address is the edit link.
  - A separate read-only share link works without JavaScript and prints cleanly.
- **Works on phones.** Plan, Places, and Map & budget become tabs, and the plan shows one day at a time.
- **Light and dark**, following your system setting.

The demo is three days in Jaipur with 22 real places. It's left half-planned, with one deliberate problem (Bapu Bazaar
on a Sunday) so you can see the warnings.

## How it's built

- **Next.js 15** (App Router), React 19, dnd-kit, Leaflet.
- **Postgres on Neon**, via `pg` and Drizzle. Hosted on **Vercel** in Singapore (`sin1`), next to the database.
- **Saving.** The version check is a single `UPDATE … WHERE version = $base RETURNING *`. Under concurrent saves exactly
  one wins, and a test proves it on a real Postgres.
- **Cleanup.** A nightly Vercel schedule (03:30 IST) deletes demo copies nobody changed within 2 days, and any trip not
  saved for 30 days.
- **Creation cap.** New trips are limited to 300 an hour across the site.

## Run it locally

Needs Node 20.9 or later and Docker.

```bash
npm install
docker run -d --name wander-pg -e POSTGRES_PASSWORD=local -e POSTGRES_DB=wander \
  -p 127.0.0.1:5449:5432 --restart unless-stopped postgres:17-alpine
cp .env.example .env.development.local     # and .env.production.local for `next start`
npm run db:migrate:local
npm run dev                                # http://localhost:3300
```

The map uses OpenStreetMap tiles. They load only when the map is on screen. To use another provider, set
`NEXT_PUBLIC_TILE_URL` and `NEXT_PUBLIC_TILE_ATTRIBUTION`. If tiles can't load, the stops and routes still show, with a
note saying the background is missing.

## Tests

```bash
npm run lint && npm run typecheck
npm test                                   # 23 unit tests (PGlite, no setup needed)
TEST_DATABASE_URL=postgres://postgres:local@127.0.0.1:5449/wander npm test   # + the real-Postgres race test
npm run build && npm run test:e2e          # 8 Playwright tests against `next start`
```

**Unit tests cover:**

- travel estimates
- timetables: waits, closed days, closing before arrival or mid-visit, split hours
- a property test showing that reordering never makes a day longer, never adds problems and never loses a stop
- moving places and budget sums
- saving: the version conflict, the share link not working as an edit link, the creation cap, and the nightly cleanup

**Browser tests cover:**

- the full planning flow
- the two-tab conflict
- the tile-failure fallback
- drag and drop
- the phone layout
- a check that fails if the production build ships without its styles

Tests never fetch real map tiles.

## Honest limits

- Travel times are estimates from straight-line distance (×1.35 for roads, at city auto speeds), not live traffic. The
  map's dashed lines show the order of stops, not the road.
- Opening hours and fees are indicative and change often. The app says so.
- The edit link is the only key: there are no accounts, and a lost link can't be recovered. Trips nobody saves for 30
  days are deleted.

Read the [case study](docs/case-study.md) for the design decisions, and the [design proposal](docs/design-proposal.md)
for the redesign and the move to Vercel.
