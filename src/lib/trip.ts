import { z } from "zod";
import { PLACE_BY_ID, type Place } from "./places";
import { scheduleDay, type DaySchedule } from "./schedule";

export const MAX_DAYS = 7;

export const TripInput = z.object({
  title: z.string().trim().min(1, "Give the trip a name.").max(60),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a YYYY-MM-DD date."),
  dayStartMin: z.number().int().min(5 * 60).max(12 * 60),
  travellers: z.number().int().min(1).max(12),
  budgetPaise: z.number().int().min(0).max(10_00_000_00),
  days: z
    .array(z.array(z.string()).max(12, "That's a lot for one day. Keep it to 12 stops."))
    .min(1)
    .max(MAX_DAYS, `Plan up to ${MAX_DAYS} days.`)
    .refine((days) => days.flat().every((id) => PLACE_BY_ID.has(id) && id !== "hotel"), "Unknown place.")
    .refine((days) => new Set(days.flat()).size === days.flat().length, "A place can only be on the plan once."),
});
export type TripInput = z.infer<typeof TripInput>;

export interface Trip extends TripInput {
  id: string;
  shareId: string;
  version: number;
  updatedAt: string;
}

export function dateOf(startDate: string, dayIndex: number): Date {
  const d = new Date(`${startDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dayIndex);
  return d;
}

export function planTrip(t: TripInput) {
  const days = t.days.map((ids, i) => {
    const date = dateOf(t.startDate, i);
    const places = ids.map((id) => PLACE_BY_ID.get(id)!) as Place[];
    const schedule: DaySchedule = scheduleDay(places, { weekday: date.getUTCDay(), startMin: t.dayStartMin, travellers: t.travellers });
    return { index: i, date: date.toISOString().slice(0, 10), weekday: date.getUTCDay(), schedule };
  });
  const fees = days.reduce((a, d) => a + d.schedule.fees, 0);
  const fares = days.reduce((a, d) => a + d.schedule.fares, 0);
  const byCategory: Record<string, number> = {};
  for (const d of days) for (const s of d.schedule.stops) byCategory[s.place.category] = (byCategory[s.place.category] ?? 0) + s.place.feePaise * t.travellers;
  byCategory.transport = fares;
  return {
    days,
    spend: { totalPaise: fees + fares, feesPaise: fees, faresPaise: fares, byCategory, overBy: t.budgetPaise ? Math.max(0, fees + fares - t.budgetPaise) : 0 },
    issues: days.reduce((a, d) => a + d.schedule.issues, 0),
  };
}

/** Moves a place: from wherever it is (or the library) to `toDay` at `index`. Pure; returns new days. */
export function movePlace(days: string[][], id: string, toDay: number | null, index: number): string[][] {
  const next = days.map((d) => d.filter((x) => x !== id));
  if (toDay == null) return next;
  const target = next[toDay];
  if (!target) return days;
  const i = Math.max(0, Math.min(index, target.length));
  target.splice(i, 0, id);
  return next;
}
