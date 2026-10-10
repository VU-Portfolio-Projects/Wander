import type { TripInput } from "./trip";

/** The next Saturday on or after `from`, so the demo always has a Sunday in it (Bapu Bazaar closes on Sundays). */
export function nextSaturday(from: Date): string {
  const d = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate()));
  d.setUTCDate(d.getUTCDate() + ((6 - d.getUTCDay() + 7) % 7 || 7));
  return d.toISOString().slice(0, 10);
}

/** A half-planned three-day trip, with one problem left in on purpose so the warnings show. */
export function demoTrip(now = new Date()): TripInput {
  return {
    title: "Three days in Jaipur",
    startDate: nextSaturday(now),
    dayStartMin: 8 * 60 + 30,
    travellers: 2,
    budgetPaise: 12_000_00,
    days: [
      ["rawat", "amber-fort", "panna-meena", "jal-mahal", "nahargarh-fort"],
      ["hawa-mahal", "city-palace", "jantar-mantar", "lmb", "bapu-bazaar", "albert-hall"],
      ["patrika-gate"],
    ],
  };
}
