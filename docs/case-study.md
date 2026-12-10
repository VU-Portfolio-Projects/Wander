# Wander: a trip planner that thinks in time, not lists

**Role:** product designer and engineer.
**Platform:** web, on laptop and phone.
**Stack:** Next.js, dnd-kit, Leaflet, Postgres on Neon, hosted on Vercel.
**Live:** <https://wander-jaipur.vercel.app>

## The problem

Most trip planners are lists with a map beside them. You pick ten places for a day. Then, on the day, you find out that
the fort takes three hours, the ride between two sights is fifty minutes, and the bazaar you saved for the afternoon is
shut on Sundays.

The question a planner should answer is not "what will I see?" but "**does this day actually work?**":

1. How long does each place really take, and how long is the ride between them?
2. Will it be open when I get there, on that day of the week?
3. When will I be back, and what will it cost?

## Decisions

### Draw the day to scale

Each day is a column on a shared hour ruler, like a railway timetable.

- A stop's height is the time you'll spend there.
- The gap above a stop is the ride from the previous one.

So a long visit looks long, a long ride looks like empty track, and a day that runs late is visibly taller than the
others. Waiting for a gate to open is drawn as a hatched gap: it's time you lose, but it isn't a problem.

This is the one bold element of the design. Everything else (library, map, budget) stays quiet.

### Problems in plain words, on the stop that has them

The schedule engine works out the arrival time at every stop from the actual date. It checks that time against the
place's hours for that weekday. When something is wrong, the stop turns red and says exactly what:

- "Closed on Sundays."
- "Closes at 4:30 pm; you'd arrive at 5:12 pm."
- "Closes at 5:00 pm, leaving only 40 of the 120 min you'd want."

Split hours are handled properly. Birla Mandir closes from noon to 3 pm, so arriving at 1 pm means a wait, not an error.

Each day header counts its problems. But nothing told you at trip level that a problem existed, so the header now has a
chip. It reads "1 problem" in red, or "No clashes" in green. Clicking it jumps to the first clashing stop and moves
keyboard focus there; on a phone it also switches to that day.

### Reordering that optimises the right thing

The first version of **Reorder** minimised driving. Testing it on the demo showed the flaw: it saved six minutes of
driving by arriving at City Palace 43 minutes before it opened.

It now minimises **the time you get back to the hotel**, which counts waits as well as rides. Every opening-hours problem
carries a heavy penalty, so it never trades driving time for a closed museum. It runs 2-opt from both your current
order and a nearest-neighbour route, and only offers a change if it's strictly better. The button says what you'll gain
("Reorder: back 25 min earlier"), and the result can be undone.

A property test runs it on 150 random days and checks that it never makes a day longer, never adds problems, and never
loses a stop.

### Drag and drop isn't the only way

Dragging is the fastest way to plan, but it can't be the only one:

- Every place has an **Add** control. Every stop has a menu with **Move earlier**, **Move later**, **Move to day N**
  and **Remove**. The menu works from the keyboard: arrow keys move through it, and Escape returns focus to where you
  were.
- Keyboard dragging works (space, arrow keys, space), and screen readers hear "Moved Birla Mandir to day 3, position 2."
- Drops land where the pointer is, not on the nearest corner of a column. The first build dropped onto the wrong day.
  A browser test now drags a place onto a day and checks where it lands.
- Ctrl/Cmd+Z undoes any change, and big changes show a toast with **Undo**.

### One panel, one day, on a phone

The first version simply shrank the desktop layout. On a phone you got five settings, then all 22 places, then the day
columns in a strip that scrolled sideways. You had to scroll past the whole library to see your plan.

Now:

- A bottom tab bar switches between **Plan**, **Places** and **Map & budget**.
- The plan shows one day at a time, with a row of day chips. A chip carries a red count if its day has a problem.
- Adding a place from the Places tab puts it on the day you were just looking at, so it takes one tap. A toast confirms
  it, with Undo.
- Settings fold behind a button.

### Making ownership obvious

There are no accounts. Starting the demo gives you your own copy, and the page's address is the edit link. That used to
be explained only in fine print.

Now a first-visit note says it in one sentence and offers **Copy edit link**, and the landing page says it before you
click. Both also say what happens to trips nobody touches: they're deleted after 30 days. On a public demo, old copies
have to be cleaned up, and people deserve to know that.

### Saving that can't lose work

Changes save automatically about 0.7 seconds after you stop. Every save carries the version it was based on. If the
trip changed in another tab, the save is refused rather than overwriting it, and you're offered **Use their version**
or **Keep mine**. If you go offline, it says so and retries when you're back. If you try to leave with changes the
server hasn't confirmed, the browser warns you.

On Postgres, the check and the write are one statement (`UPDATE … WHERE version = $base`). Even ten saves racing on
separate connections produce exactly one winner, and a test runs that race on a real database.

Saves from one tab are queued. In the first version, an edit made while a save was in flight could conflict with the
tab's own earlier save. That can't happen now.

The edit link and the share link are different unguessable IDs. The share link only opens a read-only, printable
itinerary.

## Visual direction

I avoided the usual travel look of photos, rounded cards and pastel gradients. The design follows the timetable idea
instead:

- **Type.** **Big Shoulders Display**, a condensed face drawn from Chicago's signage, for headings and days. **Manrope**
  for everything else.
- **Landing.** A dark departure board with amber times.
- **Accent.** A pink that nods to Jaipur, used only for the main call to action.
- **Day colours.** A categorical palette checked for colour-blind separation. Each colour appears with its day number,
  never as the only label.
- **Contrast.** Small text meets WCAG AA in both light and dark mode. Stop numbers sit in a day-coloured ring instead of
  white on yellow, and map pins choose white or dark text per colour.
- **Dark mode.** It follows the system setting and darkens the map tiles with a filter rather than fetching a second
  set.

## Hosting

The app runs on Vercel in Singapore, next to a Neon Postgres database. The original version stored trips in a SQLite
file, which can't persist on serverless hosting.

Because every visitor gets their own copy of the demo, two safeguards keep the database small:

- A nightly scheduled function deletes demo copies nobody changed within two days, and any trip not saved for a month.
- Trip creation is capped at 300 an hour across the site.

The map uses OpenStreetMap's volunteer-run tile servers, so it loads only when it's on screen. It sends the site's
origin as the Referer, never the edit link.

## Honest limits, stated in the product

- Travel time is estimated from straight-line distance (×1.35 for roads, at typical auto speeds). The map says its
  lines show order, not roads.
- Opening hours and fees are labelled as indicative.
- If the map tiles fail, the stops and routes still draw, and a note explains what's missing. A browser test blocks the
  tile server to check this.

## What I'd do next

- Real routing (OSRM or similar) for travel times, with a cache.
- "Must be here at" anchors: a 7 pm dinner booking that the rest of the day plans around.
- More cities, and importing places from a saved Google Maps list.
- An optional account, so a lost edit link isn't a lost trip.
