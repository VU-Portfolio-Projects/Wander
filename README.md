# Wander

Plan a trip by dragging places into days. Wander turns each day into a timetable showing when you leave, how long each ride takes, when you'll wait for a gate to open, and which places are closed by the time you get there. It also keeps a running budget for the whole trip.

![Editor](docs/images/editor.png)

## What it does

- **Drag places into days**, reorder them, or move them between days. Every action also has a non-drag version: an **Add to…** menu on each place, and a menu on each stop with **Move earlier**, **Move later**, **Move to day 2** and **Remove**. Keyboard drag works too (space to pick up, arrow keys, space to drop), with spoken announcements for screen readers.
- **Each day is drawn to scale.** A stop's height is how long you'll spend there, and the gaps are the ride between stops, so the columns line up with the hour ruler. Waits for opening time are shown as hatched gaps.
- **Opening hours checked against the actual date.** It flags places closed on that day of the week (Bapu Bazaar on Sundays, the Anokhi Museum on Mondays), places that close before you'd arrive, places that would close mid-visit, and split hours (Birla Mandir closes from noon to 3 pm).
- **Reorder** finds the order that gets you back to the hotel earliest without creating opening-hours problems. You can undo it, and Ctrl/Cmd+Z undoes any change.
- **Budget**: entry fees and meals for everyone travelling, plus estimated auto and cab fares, against a budget you set.
- **Map** with numbered stops in each day's colour, and days you can show or hide.
- **Saves as you go**, with a version check so two tabs can't silently overwrite each other. Each trip has an edit link and a separate **read-only share link** that prints well.

The demo is three days in Jaipur with 22 real places. It's left half-planned, with one deliberate problem (Bapu Bazaar on a Sunday) so the warnings are visible.

| Dragging onto a day | After fixing and reordering | Share link |
|---|---|---|
| ![Dragging](docs/images/dragging.png) | ![Reordered](docs/images/reordered.png) | ![Share](docs/images/share.png) |

## Run it

Needs Node 22.13 or later (it uses the built-in `node:sqlite`).

```bash
npm install
npm run dev        # http://localhost:3300
```

The map uses OpenStreetMap tiles by default. To use another tile provider, set `NEXT_PUBLIC_TILE_URL` and `NEXT_PUBLIC_TILE_ATTRIBUTION`. If the tiles can't load, the stops and routes still show, with a note saying the background is missing.

## Tests

```bash
npm test
```

There are 18 tests. They cover travel estimates; timetables (waits, closed days, closing before arrival or mid-visit, split hours); a property test showing that reordering never makes a day longer, never adds problems and never loses a stop; moving places; budget sums; and saving, including the version conflict and the share link not working as an edit link.

## Honest limits

- Travel times are estimates from straight-line distance (×1.35 for roads, at city auto speeds), not live traffic routing. The map's dashed lines show the order of stops, not the road.
- Opening hours and fees are indicative and change often. The app says so.

Read the [case study](docs/case-study.md) for the design decisions.
