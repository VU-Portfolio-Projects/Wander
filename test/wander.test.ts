import { describe, expect, it } from "vitest";
import { demoTrip, nextSaturday } from "@/lib/demo";
import { PLACE_BY_ID, PLACES } from "@/lib/places";
import { fareFor, fmt, haversineKm, leg, optimiseDay, routeMinutes, scheduleDay } from "@/lib/schedule";
import { TripError, createTrip, getShared, getTrip, openDb, saveTrip } from "@/lib/store";
import { movePlace, planTrip } from "@/lib/trip";

const P = (...ids: string[]) => ids.map((id) => PLACE_BY_ID.get(id)!);
const SAT = 6;
const SUN = 0;
const MON = 1;

describe("distances and travel", () => {
  it("measures straight-line distance", () => {
    // Hawa Mahal to Amber Fort is roughly 7.4 km as the crow flies.
    expect(haversineKm(PLACE_BY_ID.get("hawa-mahal")!, PLACE_BY_ID.get("amber-fort")!)).toBeCloseTo(7.4, 0);
  });
  it("walks short hops and rides longer ones", () => {
    expect(leg(PLACE_BY_ID.get("city-palace")!, PLACE_BY_ID.get("jantar-mantar")!).mode).toBe("walk");
    const ride = leg(PLACE_BY_ID.get("hawa-mahal")!, PLACE_BY_ID.get("amber-fort")!);
    expect(ride.mode).toBe("auto");
    expect(ride.minutes).toBeGreaterThan(30);
    expect(fareFor(ride)).toBeGreaterThan(40_00);
  });
});

describe("a day's timetable", () => {
  it("chains arrivals, visits and travel from the hotel and back", () => {
    const d = scheduleDay(P("hawa-mahal", "city-palace"), { weekday: SAT, startMin: 9 * 60, travellers: 2 });
    const [a, b] = d.stops;
    expect(a!.arrive).toBe(9 * 60 + a!.leg.minutes);
    expect(b!.arrive).toBe(a!.end + b!.leg.minutes);
    expect(d.backAt).toBe(b!.end + d.returnLeg.minutes);
    expect(d.fees).toBe((50_00 + 300_00) * 2);
  });

  it("waits for opening time instead of calling it a problem", () => {
    const d = scheduleDay(P("city-palace"), { weekday: SAT, startMin: 7 * 60, travellers: 1 });
    expect(d.stops[0]!.start).toBe(9 * 60 + 30);
    expect(d.stops[0]!.issues.map((i) => i.kind)).toEqual(["wait"]);
    expect(d.issues).toBe(0);
  });

  it("flags a place that's closed that day of the week", () => {
    expect(scheduleDay(P("bapu-bazaar"), { weekday: SUN, startMin: 11 * 60, travellers: 1 }).stops[0]!.issues[0]!.kind).toBe("closed_day");
    expect(scheduleDay(P("anokhi-museum"), { weekday: MON, startMin: 11 * 60, travellers: 1 }).issues).toBe(1);
    expect(scheduleDay(P("anokhi-museum"), { weekday: SAT, startMin: 11 * 60, travellers: 1 }).issues).toBe(0);
  });

  it("flags arriving after closing, and closing mid-visit", () => {
    const late = scheduleDay(P("hawa-mahal"), { weekday: SAT, startMin: 17 * 60, travellers: 1 });
    expect(late.stops[0]!.issues[0]!.kind).toBe("closed_by_arrival");
    const tight = scheduleDay(P("city-palace"), { weekday: SAT, startMin: 15 * 60 + 30, travellers: 1 });
    expect(tight.stops[0]!.issues.some((i) => i.kind === "closes_during_visit")).toBe(true);
  });

  it("uses the second window for places with split hours", () => {
    // Birla Mandir closes 12:00–15:00. Arriving at 1 pm means waiting for 3 pm.
    const d = scheduleDay(P("birla-mandir"), { weekday: SAT, startMin: 12 * 60 + 40, travellers: 1 });
    expect(d.stops[0]!.start).toBe(15 * 60);
    expect(d.issues).toBe(0);
  });

  it("formats times as people read them", () => {
    expect(fmt(8 * 60 + 5)).toBe("8:05 am");
    expect(fmt(12 * 60)).toBe("12:00 pm");
    expect(fmt(0)).toBe("12:00 am");
  });
});

describe("optimising a day", () => {
  it("never makes the day longer, never adds problems, and keeps every stop", () => {
    for (let i = 0; i < 150; i++) {
      const pool = [...PLACES].sort(() => Math.random() - 0.5).slice(0, 2 + Math.floor(Math.random() * 6));
      const opts = { weekday: Math.floor(Math.random() * 7), startMin: 8 * 60 + 30, travellers: 2 };
      const out = optimiseDay(pool, opts);
      expect(out.map((p) => p.id).sort()).toEqual(pool.map((p) => p.id).sort());
      expect(scheduleDay(out, opts).issues).toBeLessThanOrEqual(scheduleDay(pool, opts).issues);
      if (scheduleDay(out, opts).issues === scheduleDay(pool, opts).issues) expect(scheduleDay(out, opts).backAt).toBeLessThanOrEqual(scheduleDay(pool, opts).backAt);
    }
  });

  it("untangles an obviously bad order", () => {
    const zigzag = P("amber-fort", "albert-hall", "panna-meena", "hawa-mahal");
    const out = optimiseDay(zigzag, { weekday: SAT, startMin: 8 * 60 + 30, travellers: 1 });
    expect(routeMinutes(out)).toBeLessThan(routeMinutes(zigzag));
    expect(scheduleDay(out, { weekday: SAT, startMin: 8 * 60 + 30, travellers: 1 }).backAt).toBeLessThan(scheduleDay(zigzag, { weekday: SAT, startMin: 8 * 60 + 30, travellers: 1 }).backAt);
    // The two Amer stops end up next to each other.
    const ids = out.map((p) => p.id);
    expect(Math.abs(ids.indexOf("amber-fort") - ids.indexOf("panna-meena"))).toBe(1);
  });
});

describe("the trip", () => {
  it("starts the demo on a Saturday, so it includes a Sunday", () => {
    expect(nextSaturday(new Date("2026-10-10T10:00:00Z"))).toBe("2026-10-17"); // a Saturday: next week's
    expect(new Date(`${demoTrip(new Date("2026-10-08T00:00:00Z")).startDate}T00:00:00Z`).getUTCDay()).toBe(6);
  });
  it("keeps the demo's one deliberate problem: Bapu Bazaar on a Sunday", () => {
    const p = planTrip(demoTrip(new Date("2026-10-08T00:00:00Z")));
    expect(p.issues).toBe(1);
    expect(p.days[1]!.schedule.stops.find((s) => s.place.id === "bapu-bazaar")!.issues[0]!.kind).toBe("closed_day");
  });
  it("adds up spend by category and against the budget", () => {
    const t = demoTrip();
    const p = planTrip({ ...t, budgetPaise: 1000_00 });
    const sum = Object.values(p.spend.byCategory).reduce((a, b) => a + b, 0);
    expect(sum).toBe(p.spend.totalPaise);
    expect(p.spend.overBy).toBe(p.spend.totalPaise - 1000_00);
  });
  it("moves places between days and back to the library", () => {
    const days = [["a", "b"], ["c"]];
    expect(movePlace(days, "a", 1, 0)).toEqual([["b"], ["a", "c"]]);
    expect(movePlace(days, "c", 0, 1)).toEqual([["a", "c", "b"], []]);
    expect(movePlace(days, "b", null, 0)).toEqual([["a"], ["c"]]);
    expect(movePlace(days, "x", 0, 99)).toEqual([["a", "b", "x"], ["c"]]);
  });
});

describe("saving", () => {
  it("creates trips with separate edit and share ids", () => {
    const db = openDb(":memory:");
    const t = createTrip(db, demoTrip());
    expect(t.id).not.toBe(t.shareId);
    expect(getShared(db, t.shareId)!.title).toBe(t.title);
    expect(getTrip(db, t.shareId)).toBeNull(); // the share link can't be used to edit
  });
  it("refuses a save based on an old version, and returns the current one", () => {
    const db = openDb(":memory:");
    const t = createTrip(db, demoTrip());
    const input = { ...demoTrip(), title: "Tab A" };
    saveTrip(db, t.id, 1, input);
    try {
      saveTrip(db, t.id, 1, { ...input, title: "Tab B" });
      throw new Error("should conflict");
    } catch (e) {
      expect((e as TripError).code).toBe("conflict");
      expect((e as TripError).current!.title).toBe("Tab A");
    }
  });
  it("rejects plans with unknown or duplicated places", () => {
    const db = openDb(":memory:");
    expect(() => createTrip(db, { ...demoTrip(), days: [["nowhere"]] })).toThrow(TripError);
    expect(() => createTrip(db, { ...demoTrip(), days: [["hawa-mahal"], ["hawa-mahal"]] })).toThrow("only be on the plan once");
  });
});

describe("optimising prefers getting back early over driving less", () => {
  it("doesn't save six minutes of driving by adding a 40-minute wait", () => {
    const day2 = P("hawa-mahal", "city-palace", "jantar-mantar", "lmb", "albert-hall");
    const opts = { weekday: SUN, startMin: 8 * 60 + 30, travellers: 2 };
    const out = scheduleDay(optimiseDay(day2, opts), opts);
    const waits = out.stops.flatMap((s) => s.issues).filter((i) => i.kind === "wait").reduce((a, i) => a + (i.kind === "wait" ? i.minutes : 0), 0);
    expect(waits).toBeLessThan(30);
  });
});
