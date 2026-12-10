import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { beforeEach, describe, expect, it } from "vitest";
import { trips } from "../db/schema";
import { demoTrip } from "@/lib/demo";
import { CREATES_PER_HOUR, RETENTION_DAYS, UNTOUCHED_DEMO_DAYS } from "@/lib/policy";
import { TripError, cleanupTrips, createTrip, getShared, getTrip, saveTrip, type Db } from "@/lib/store";

// An in-process Postgres (PGlite) with the real migrations applied, so these
// tests exercise the same SQL the app runs on Neon.
let db: Db;
beforeEach(async () => {
  const client = drizzle({ client: new PGlite() });
  await migrate(client, { migrationsFolder: "drizzle" });
  db = client as unknown as Db;
});

const DAY = 86_400_000;

describe("saving", () => {
  it("creates trips with separate edit and share ids", async () => {
    const t = await createTrip(db, demoTrip());
    expect(t.id).not.toBe(t.shareId);
    expect(t.version).toBe(1);
    expect((await getShared(db, t.shareId))!.title).toBe(t.title);
    expect(await getTrip(db, t.shareId)).toBeNull(); // the share link can't be used to edit
  });

  it("gives every visitor their own copy of the demo", async () => {
    const a = await createTrip(db, demoTrip());
    const b = await createTrip(db, demoTrip());
    expect(a.id).not.toBe(b.id);
    await saveTrip(db, a.id, 1, { ...demoTrip(), title: "Mine" });
    expect((await getTrip(db, b.id))!.title).toBe("Three days in Jaipur");
  });

  it("saves and bumps the version", async () => {
    const t = await createTrip(db, demoTrip());
    const saved = await saveTrip(db, t.id, 1, { ...demoTrip(), title: "Renamed" });
    expect(saved.version).toBe(2);
    expect(saved.title).toBe("Renamed");
  });

  it("refuses a save based on an old version, and returns the current one", async () => {
    const t = await createTrip(db, demoTrip());
    const input = { ...demoTrip(), title: "Tab A" };
    await saveTrip(db, t.id, 1, input);
    const err = await saveTrip(db, t.id, 1, { ...input, title: "Tab B" }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(TripError);
    expect((err as TripError).code).toBe("conflict");
    expect((err as TripError).status).toBe(409);
    expect((err as TripError).current!.title).toBe("Tab A");
  });

  it("says not found for an unknown trip", async () => {
    const err = await saveTrip(db, "nope", 1, demoTrip()).catch((e: unknown) => e);
    expect((err as TripError).status).toBe(404);
  });

  it("rejects plans with unknown or duplicated places", async () => {
    await expect(createTrip(db, { ...demoTrip(), days: [["nowhere"]] })).rejects.toThrow(TripError);
    await expect(createTrip(db, { ...demoTrip(), days: [["hawa-mahal"], ["hawa-mahal"]] })).rejects.toThrow("only be on the plan once");
  });
});

describe("creation limit", () => {
  it("refuses new trips once the hourly limit is reached", async () => {
    const now = new Date("2026-12-11T10:00:00Z");
    const rows = Array.from({ length: CREATES_PER_HOUR }, (_, i) => ({ id: `t${i}`, shareId: `s${i}`, data: demoTrip(now), createdAt: new Date(now.getTime() - 60_000), updatedAt: now }));
    await db.insert(trips).values(rows);
    const err = await createTrip(db, demoTrip(now), { now }).catch((e: unknown) => e);
    expect((err as TripError).status).toBe(429);
    // An hour later the window has moved on.
    await expect(createTrip(db, demoTrip(now), { now: new Date(now.getTime() + 3600_000) })).resolves.toMatchObject({ version: 1 });
  });
});

describe("nightly cleanup", () => {
  it("deletes untouched demo copies and long-abandoned trips, and keeps the rest", async () => {
    const now = new Date("2026-12-11T22:00:00Z");
    const ago = (days: number) => new Date(now.getTime() - days * DAY);
    const fresh = await createTrip(db, demoTrip(), { now: ago(0.5) });
    const untouched = await createTrip(db, demoTrip(), { now: ago(UNTOUCHED_DEMO_DAYS + 1) });
    const edited = await createTrip(db, demoTrip(), { now: ago(UNTOUCHED_DEMO_DAYS + 1) });
    await saveTrip(db, edited.id, 1, { ...demoTrip(), title: "Edited" }, ago(UNTOUCHED_DEMO_DAYS));
    const abandoned = await createTrip(db, demoTrip(), { now: ago(RETENTION_DAYS + 5) });
    await saveTrip(db, abandoned.id, 1, { ...demoTrip(), title: "Old" }, ago(RETENTION_DAYS + 1));
    const posted = await createTrip(db, demoTrip(), { origin: "api", now: ago(UNTOUCHED_DEMO_DAYS + 1) });

    expect(await cleanupTrips(db, now)).toEqual({ deleted: 2 });
    expect(await getTrip(db, untouched.id)).toBeNull();
    expect(await getTrip(db, abandoned.id)).toBeNull();
    for (const kept of [fresh, edited, posted]) expect(await getTrip(db, kept.id)).not.toBeNull();

    // Idempotent.
    expect(await cleanupTrips(db, now)).toEqual({ deleted: 0 });
  });
});
