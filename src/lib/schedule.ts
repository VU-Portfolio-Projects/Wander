import { HOTEL, type Place, type Window } from "./places";

/**
 * Turns an ordered list of places into a timed day: when you leave, how long
 * the ride takes, when you arrive, whether you have to wait for it to open,
 * and whether it's closed by the time you get there. Every day starts and
 * ends at the hotel.
 */

export const ROAD_FACTOR = 1.35; // roads aren't straight lines
export const WALK_UNDER_KM = 0.9; // anything closer, you walk

export type Leg = { km: number; minutes: number; mode: "walk" | "auto" };

export function haversineKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/**
 * Travel estimate. Short hops are on foot (4.5 km/h). Anything else is an
 * auto-rickshaw or cab: city traffic averages about 18 km/h, plus 8 minutes
 * to find one and get going.
 */
export function leg(a: Place, b: Place): Leg {
  const km = haversineKm(a, b) * ROAD_FACTOR;
  if (a.id === b.id) return { km: 0, minutes: 0, mode: "walk" };
  if (km < WALK_UNDER_KM) return { km, minutes: Math.max(3, Math.round((km / 4.5) * 60)), mode: "walk" };
  return { km, minutes: Math.round((km / 18) * 60 + 8), mode: "auto" };
}

/** Indicative auto/cab fare: ₹40 minimum, then about ₹22 a km. */
export function fareFor(l: Leg): number {
  if (l.mode === "walk") return 0;
  return Math.max(40_00, Math.round(l.km * 22) * 100);
}

export type Issue =
  | { kind: "closed_day"; message: string }
  | { kind: "closed_by_arrival"; message: string }
  | { kind: "closes_during_visit"; message: string }
  | { kind: "wait"; minutes: number; message: string }
  | { kind: "late"; message: string };

export interface Stop {
  place: Place;
  leg: Leg;
  /** Minutes after midnight. */
  arrive: number;
  start: number;
  end: number;
  issues: Issue[];
}

export interface DaySchedule {
  stops: Stop[];
  returnLeg: Leg;
  backAt: number;
  travelMinutes: number;
  fees: number; // paise, for all travellers
  fares: number; // paise
  issues: number; // count of blocking issues (not waits)
}

export const LATE_AFTER = 22 * 60;

export const fmt = (min: number) => {
  const m = ((Math.round(min) % 1440) + 1440) % 1440;
  const h = Math.floor(m / 60);
  const mm = String(m % 60).padStart(2, "0");
  return `${h % 12 === 0 ? 12 : h % 12}:${mm} ${h < 12 ? "am" : "pm"}`;
};

const DAY_NAMES = ["Sundays", "Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays"];

/** First opening window in which a visit starting at or after `arrive` can begin. */
function windowFor(windows: Window[], arrive: number): Window | null {
  for (const win of windows) if (arrive < win[1]) return win;
  return null;
}

export function scheduleDay(places: Place[], opts: { weekday: number; startMin: number; travellers: number }): DaySchedule {
  const stops: Stop[] = [];
  let clock = opts.startMin;
  let prev: Place = HOTEL;
  let travel = 0;
  let fees = 0;
  let fares = 0;
  let blocking = 0;
  for (const place of places) {
    const l = leg(prev, place);
    travel += l.minutes;
    fares += fareFor(l);
    const arrive = clock + l.minutes;
    const windows = place.hours[opts.weekday] ?? [];
    const issues: Issue[] = [];
    let start = arrive;
    if (windows.length === 0) {
      issues.push({ kind: "closed_day", message: `Closed on ${DAY_NAMES[opts.weekday]}.` });
    } else {
      const win = windowFor(windows, arrive);
      if (!win) {
        const last = windows[windows.length - 1]!;
        issues.push({ kind: "closed_by_arrival", message: `Closes at ${fmt(last[1])}; you'd arrive at ${fmt(arrive)}.` });
      } else {
        if (arrive < win[0]) {
          start = win[0];
          issues.push({ kind: "wait", minutes: win[0] - arrive, message: `Opens at ${fmt(win[0])}, a ${win[0] - arrive} min wait.` });
        }
        if (start + place.visitMin > win[1]) {
          issues.push({ kind: "closes_during_visit", message: `Closes at ${fmt(win[1])}, leaving only ${win[1] - start} of the ${place.visitMin} min you'd want.` });
        }
      }
    }
    const end = start + place.visitMin;
    if (end > LATE_AFTER) issues.push({ kind: "late", message: `Runs past ${fmt(LATE_AFTER)}.` });
    blocking += issues.filter((i) => i.kind !== "wait").length;
    fees += place.feePaise * opts.travellers;
    stops.push({ place, leg: l, arrive, start, end, issues });
    clock = end;
    prev = place;
  }
  const back = leg(prev, HOTEL);
  travel += back.minutes;
  fares += fareFor(back);
  return { stops, returnLeg: back, backAt: clock + back.minutes, travelMinutes: travel, fees, fares, issues: blocking };
}

/** Total travel for an order, hotel to hotel. */
export function routeMinutes(order: Place[]): number {
  let total = 0;
  let prev = HOTEL;
  for (const p of order) {
    total += leg(prev, p).minutes;
    prev = p;
  }
  return total + leg(prev, HOTEL).minutes;
}

/**
 * Reorders a day so you're back at the hotel as early as possible: less time
 * on the road and less time waiting for gates to open. Every opening-hours
 * problem carries a heavy penalty, so it never trades ten minutes of driving
 * for a closed museum. Ties go to the order with less travel. Starts from both the current
 * order and a nearest-neighbour route from the hotel, improves each with
 * 2-opt (reversing a stretch of stops) until nothing gets better, and keeps
 * the current order unless something is strictly better.
 */
export function optimiseDay(places: Place[], opts: { weekday: number; startMin: number; travellers: number }): Place[] {
  if (places.length < 2) return places;
  const cost = (o: Place[]) => {
    const d = scheduleDay(o, opts);
    return d.issues * 10_000 + d.backAt + d.travelMinutes / 1000;
  };

  const nearest: Place[] = [];
  const remaining = [...places];
  let at: Place = HOTEL;
  while (remaining.length) {
    remaining.sort((a, b) => leg(at, a).minutes - leg(at, b).minutes || a.id.localeCompare(b.id));
    at = remaining.shift()!;
    nearest.push(at);
  }

  const twoOpt = (start: Place[]) => {
    let best = start;
    let bestCost = cost(best);
    let improved = true;
    while (improved) {
      improved = false;
      for (let i = 0; i < best.length - 1; i++) {
        for (let j = i + 1; j < best.length; j++) {
          const candidate = [...best.slice(0, i), ...best.slice(i, j + 1).reverse(), ...best.slice(j + 1)];
          const c = cost(candidate);
          if (c < bestCost) {
            best = candidate;
            bestCost = c;
            improved = true;
          }
        }
      }
    }
    return { order: best, cost: bestCost };
  };

  const a = twoOpt(places);
  const b = twoOpt(nearest);
  const winner = b.cost < a.cost ? b : a;
  return winner.cost < cost(places) ? winner.order : places;
}
