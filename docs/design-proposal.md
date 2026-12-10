# Wander: design proposal and Vercel move

Written for the owner, December 2026. Everything under "Proposed design" and "Hosting on Vercel" has been built. It is
live at <https://wander-jaipur.vercel.app>.

## Where it stands (before this work)

**What worked.** The core idea is strong and well executed on a laptop. Each day is a column on a shared hour ruler,
and a stop's height is its visit length. The schedule engine checks opening hours against the real weekday, including
split hours. "Reorder" minimises time back at the hotel, not driving, and a property test covers it. Drag and drop has
menu and keyboard alternatives with screen-reader announcements. Saves carry a version number, so two tabs can't
silently overwrite each other. The 18 unit tests passed.

**What was weak.**

- **Phones.** At 360 px the header stacked five inputs above the plan. The library of 22 places came next, and the day
  columns sat below it in a strip that scrolled sideways, about one and a half columns wide
  (`docs/images/mobile.png` in the old repo). You had to scroll past the whole library to see your plan.
- **Ownership was unclear.** Every visitor already got their own copy of the demo. But the only hint that the page's
  address was the edit link was 12 px fine print at the bottom of the side panel.
- **Problems were hard to find.** Each day header counted its own problems, but nothing at trip level told you a
  problem existed or took you to it.
- **Accessibility gaps.**
  - Muted text `#7b808b` on the page colour was 3.6:1, below AA for 11 to 12 px text.
  - White numbers on the green, orange, pink and amber day colours were 2.2 to 3.2:1.
  - The map container had `role="img"` while holding interactive zoom buttons.
  - The stop's `aria-label` sat on a plain `div`, so screen readers ignored it.
  - The stop menu had `role="menu"` but no arrow keys, and focus wasn't moved into it or returned from it.
  - The budget meter's `aria-valuenow` went above its max when over budget.
  - Icon buttons were 28 px.
- **No dark mode**, although the landing page's departure board already set a dark mood.
- **A save race.** An edit made while a save was in flight was sent with the old version number. The tab could then
  conflict with its own earlier save and show "changed in another tab".
- **Architecture.** Storage was a `node:sqlite` file under `data/`. That can't persist on Vercel, where each function
  instance has its own throwaway disk.
- **Unbounded growth.** Anyone (or any script) posting to `/api/trips` added a row, and nothing was ever deleted.
- **Map tiles.** Leaflet requested OpenStreetMap tiles on page load, even when the map was off screen.
- **No lint and no browser tests**, despite claims in the case study that "the end-to-end test caught it".
- **Docs.** They said "Needs Node 22.13" for `node:sqlite` and had no word on hosting or deletion.

## Proposed design (built)

### Direction

Keep the timetable identity. It is the product's one bold idea and it reads well.

- **Type.** Big Shoulders Display for headings, day names and times. Manrope for everything else.
- **Colour.** Quiet page surfaces, and day colours from the existing colour-blind-checked palette, always paired with
  "Day N". The Jaipur pink stays for the main call to action and the brand dot only. Red means a real opening-hours
  problem. Amber hatching means a wait, which costs time but isn't an error.
- **Motion.** Minimal: a short rise on the toast and a width transition on the budget meter. Both turn off under
  `prefers-reduced-motion`.

### Light and dark

Both follow the system setting, using the same tokens (`src/app/globals.css`).

- The departure board becomes near-black in dark mode.
- Stops are tinted from `--card`, so they work on either surface.
- Map tiles are darkened with a CSS filter rather than a second tile set, so dark mode adds no tile traffic.

### Key screens and flows

1. **Landing.**
   - The same headline and departure board.
   - Three numbered points saying what the tool does.
   - One button: "Plan three days in Jaipur".
   - A plain sentence explaining the model: you get your own copy, the page you land on is your edit link, a separate
     link is read-only, and untouched trips are deleted after 30 days.
   - If the site-wide creation limit is hit, the visitor lands back here with a notice.
2. **Editor header.**
   - Brand, the trip name (editable), and a **trip-level status chip**. It reads "1 problem" in red and jumps to the
     first clashing stop (switching day on phones), or "No clashes" in green.
   - A save indicator with a coloured dot.
   - Trip settings sit inline on desktop and fold behind a "Trip settings" button on phones.
3. **First visit note.** "This is your own copy of the trip. This page's address is the edit link…", with
   **Copy edit link** and **Got it**. It is remembered per trip in `localStorage`.
4. **Desktop workspace.** As before: library, time-scaled day columns, and map, budget and share at 1440 px. Map and
   budget move under the plan below 1280 px.
5. **Phones (820 px and below).**
   - A fixed bottom tab bar: **Plan**, **Places**, **Map & budget**.
   - Plan shows **one day at a time**, with a scrollable row of day chips. Each chip has the day's colour and a red
     count badge if that day has problems.
   - Places adds to the day you were looking at, so adding is one tap ("Added Jaigarh Fort to day 3.", with Undo).
   - Nothing scrolls sideways (a test checks this).
6. **Stop menu.**
   - It opens with focus on the first item. Arrow keys, Home and End move through it, and Escape closes it and returns
     focus.
   - "Move to day N" confirms with a toast, because on a phone the stop leaves the screen.
7. **Share page.** A read-only itinerary that works without JavaScript and prints cleanly (print styles force light
   colours). The first stop of each day now says "from the hotel".

### Accessibility and mobile specifics

- AA contrast for all small text in both modes.
  - Muted text is now `#5f6470` (5.3:1).
  - Wait text is now `#8a5a00`.
  - Stop numbers are ink on card inside a day-coloured ring.
  - Map pins pick white or ink text per day colour.
- Touch targets are at least 40 px on coarse pointers: icon buttons, small buttons, selects and filter chips.
- The map is a `figure` whose caption lists every stop by day for screen readers. Leaflet's own controls stay operable.
- The stop container is a focusable `role="group"` with a label that includes any problem. The trip-level chip moves
  focus to it.
- The meter's value is clamped, and `aria-valuetext` gives "₹3,942 of ₹12,000".
- The page warns before unload while a save is pending.

## Hosting on Vercel (built and deployed)

| Before | Now |
|---|---|
| `node:sqlite` file in `data/` | Neon Postgres (`wander-db`, Singapore) via `pg` and Drizzle; migrations in `drizzle/` |
| Version check as `UPDATE … WHERE version = ?` in SQLite | Same single statement in Postgres, with `RETURNING`. Under READ COMMITTED a racing update re-checks the WHERE clause after the first commits and changes nothing. A test fires ten simultaneous saves on a real Postgres and expects exactly one winner. |
| Trips kept forever | Nightly Vercel schedule `cleanup` (03:30 IST, private function). It deletes demo copies never changed within 2 days, and any trip not saved for 30 days. |
| Unlimited creation | At most 300 new trips an hour across the site (`src/lib/policy.ts`); after that, a 429 or a notice on the landing page |
| Tiles loaded on page load | Leaflet and tiles load only when the map is near the screen. A Referer is sent with the origin only, never the edit link in the path. |

- Region `sin1` (`vercel.json`), next to the database.
- One `pg` pool per instance (`max: 5`) with `attachDatabasePool`.
- `DATABASE_URL` is validated on first use.

**Map tiles: is OpenStreetMap acceptable?** Yes, for this demo, and I kept it.

- OSM's tile policy sets no numeric limit. It forbids bulk downloading, prefetching, offline use and stripped Referers,
  and asks for visible attribution.
- A portfolio demo with a few hundred visitors a month, each viewing one city at a few zoom levels, is light,
  interactive use.
- The app now also avoids loading the map until it is visible and darkens tiles with CSS instead of fetching a second
  style.

The alternatives I checked:

- **CARTO's basemaps** now need an API key, so they no longer qualify as keyless.
- **OpenFreeMap** is keyless and unlimited, but it serves vector tiles only. That means replacing Leaflet with MapLibre
  GL (about 800 kB more JavaScript), which isn't worth it at this traffic.

If traffic ever grows, set `NEXT_PUBLIC_TILE_URL` and `NEXT_PUBLIC_TILE_ATTRIBUTION` to another provider, or move to
OpenFreeMap with MapLibre. The "tiles failed" fallback is unchanged: stops and routes still draw, with a note, and an
end-to-end test covers it by blocking the tile server.

**Nothing in Wander needs more than Hobby:**

- No long-running workers.
- One daily schedule.
- Short request handlers.

## Out of scope

- Real road routing (OSRM or similar). Travel times are still straight-line estimates, and the UI says so.
- Accounts, a list of "my trips", or recovering a lost edit link. The edit link is still the only key.
- More cities, and importing places.
- Upgrading to Next.js 16. The app stays on Next.js 15.5 (latest patch, 15.5.29). The upgrade would mean adopting Cache
  Components and re-testing drag and drop for no user-visible gain right now. It is a sensible next step for
  consistency with the other apps.
- Per-IP rate limiting. The site-wide hourly cap protects the database without storing anything about visitors. The
  Vercel Firewall can add per-IP rules without code.

## Decisions for the owner

Each item gives the assumption I built with.

1. **Retention.** Untouched demo copies are deleted after **2 days**, and any trip not saved for **30 days** is
   deleted. The landing page and the first-visit note both say so. *Assumed: a portfolio demo shouldn't keep strangers'
   plans forever, but a real visitor's edited plan should survive a few weeks.*
2. **Creation cap.** **300 new trips per hour**, site-wide. *Assumed: far above real demo traffic, low enough that a
   script can't fill Neon's free 0.5 GB (a trip is about 1 kB).*
3. **Tiles.** **OpenStreetMap** stays the default. *Assumed: portfolio-level traffic.* Revisit if Vercel Analytics
   shows thousands of map views a day.
4. **Next.js version.** Stays on **15.5**. *Assumed: consistency with the Next 16 apps matters less than shipping this
   redesign today.*
5. **Test data on production.** The browser suite ran once against production and created about ten trips. The
   cleanup schedule removes them within 2 to 30 days. *Assumed: no need to delete them by hand.*

## Deploy steps

These were run once on 2026-12-11. Repeat them for future releases.

1. Run the local checks (Docker `wander-pg` on port 5449; `.env.development.local` and `.env.production.local` point
   at it):

   ```bash
   npm run lint && npm run typecheck
   TEST_DATABASE_URL=postgres://postgres:local@127.0.0.1:5449/wander npm test
   npm run build && npm run test:e2e
   ```
2. Pull production env vars into `.env.local` (git-ignored, never hand-edited):

   ```bash
   npx vercel env pull .env.local --environment=production --yes
   ```
3. If `drizzle/` has new migrations, apply them to Neon from the laptop. Use the unpooled URL, never print it, and
   never migrate from the build:

   ```bash
   node --env-file=.env.local -e "process.env.DATABASE_URL=process.env.DATABASE_URL_UNPOOLED; require('child_process').spawnSync(process.execPath, ['node_modules/drizzle-kit/bin.cjs','migrate'], {stdio:'inherit'})"
   ```
4. Deploy once with `npx vercel deploy --prod`. The project is not connected to GitHub, and pushes don't deploy.
   Check that there is still no `-git-main-` domain.
5. Run the browser suite against production:

   ```bash
   E2E_BASE_URL=https://wander-jaipur.vercel.app npx playwright test
   ```
6. Check that the `cleanup` schedule is listed and active with `npx vercel schedules ls`.
