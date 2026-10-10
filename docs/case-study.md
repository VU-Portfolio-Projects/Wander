# Wander: a trip planner that thinks in time, not lists

**Role:** product designer and engineer. **Platform:** web (desktop first, works on phones). **Stack:** Next.js, dnd-kit, Leaflet, SQLite.

## The problem

Most trip planners are lists with a map beside them. You pick ten places for a day, then discover on the day that the fort takes three hours, the ride between the two sights is fifty minutes, and the bazaar you saved for the afternoon is shut on Sundays.

What a planner should answer is not "what will I see?" but "**does this day actually work?**":

1. How long does each place really take, and how long is the ride between them?
2. Will it be open when I get there, on that day of the week?
3. When will I be back, and what will it cost?

## Decisions

### Draw the day to scale

Each day is a column on a shared hour ruler, like a railway timetable. A stop's height is the time you'll spend there, and the gap above it is the ride from the previous stop. A long visit looks long, a long ride looks like empty track, and a day that runs late is visibly taller than the others. Waiting for a gate to open is drawn as a hatched gap, because it's time you lose but not a problem.

This is the one bold element of the design. Everything else (library, map, budget) stays quiet.

### Problems in plain words, on the stop that has them

The schedule engine works out the arrival time at every stop from the actual date and checks it against that place's hours for that weekday. When something is wrong, the stop turns red and says exactly what: "Closed on Sundays." "Closes at 4:30 pm; you'd arrive at 5:12 pm." "Closes at 5:00 pm, leaving only 40 of the 120 min you'd want." The day header counts the problems, so you can see which day needs attention without reading every stop.

Split hours are handled properly. Birla Mandir closes from noon to 3 pm, so arriving at 1 pm means a wait, not an error.

### Reordering that optimises the right thing

The first version of **Reorder** minimised driving. Testing it on the demo exposed the flaw: it saved six minutes of driving by arriving at City Palace 43 minutes before it opened. It now minimises **the time you get back to the hotel**, which counts waits as well as rides. Every opening-hours problem carries a heavy penalty, so it never trades driving time for a closed museum. It runs 2-opt from both your current order and a nearest-neighbour route, and only offers a change if it's strictly better. The button says what you'll gain ("Reorder: back 25 min earlier"), and the result can be undone.

A property test runs it on 150 random days and checks that it never makes a day longer, never adds problems, and never loses a stop.

### Drag and drop isn't the only way

Dragging is the fastest way to plan, but it can't be the only one:

- Every place has an **Add to…** menu, and every stop has a menu with **Move earlier**, **Move later**, **Move to day N** and **Remove**.
- Keyboard dragging works (space, arrow keys, space), and screen readers hear "Moved Birla Mandir to day 3, position 2."
- Drops land where the pointer is, not on the nearest corner of a column. The first build dropped onto the wrong day, and the end-to-end test caught it.
- Ctrl/Cmd+Z undoes any change, and big changes show a toast with **Undo**.

### Saving that can't lose work

Changes save automatically about 0.7 seconds after you stop. Every save carries the version it was based on, so if the trip changed in another tab, the save is refused rather than overwriting it. You're offered **Use their version** or **Keep mine**. If you go offline, it says so and retries when you're back. The edit link and the share link are different unguessable IDs, and the share link only opens a read-only, printable itinerary.

## Visual direction

I avoided the usual travel look of photos, rounded cards and pastel gradients. The design follows the timetable idea instead: **Big Shoulders Display**, a condensed face drawn from Chicago's signage, for headings and days, with **Manrope** for everything else. The landing page shows a dark departure board with amber times. The pink accent is a nod to Jaipur, and it's used only for the main call to action. Day colours come from a categorical palette checked for colour-blind separation, and each one appears with its day number, never as the only label.

## Honest limits, stated in the product

Travel time is estimated from straight-line distance (×1.35 for roads, at typical auto speeds), and the map says its lines show order, not roads. Opening hours and fees are labelled as indicative. If the map tiles fail, as they did in my build environment, the stops and routes still draw, and a note explains what's missing.

## What I'd do next

- Real routing (OSRM or similar) for travel times, with a cache.
- "Must be here at" anchors: a 7 pm dinner booking that the rest of the day plans around.
- More cities, and importing places from a saved Google Maps list.
