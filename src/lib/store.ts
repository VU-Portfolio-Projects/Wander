import { randomBytes } from "node:crypto";
import { and, count, eq, gte, lt, or, sql } from "drizzle-orm";
import type { PgAsyncDatabase } from "drizzle-orm/pg-core";
import { trips } from "../../db/schema";
import { CREATES_PER_HOUR, RETENTION_DAYS, UNTOUCHED_DEMO_DAYS } from "./policy";
import { TripInput, type Trip } from "./trip";

/** Any Drizzle Postgres client: `pg` in the app, PGlite in unit tests. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Db = PgAsyncDatabase<any, any>;

export class TripError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly current?: Trip,
  ) {
    super(message);
  }
}

// Unguessable ids: knowing the edit link is what lets you edit.
const newId = (n: number) => randomBytes(n).toString("base64url");

type Row = typeof trips.$inferSelect;

function toTrip(r: Row | undefined): Trip | null {
  if (!r) return null;
  return { ...(r.data as TripInput), id: r.id, shareId: r.shareId, version: r.version, updatedAt: r.updatedAt.toISOString() };
}

function parse(input: unknown): TripInput {
  const parsed = TripInput.safeParse(input);
  if (!parsed.success) throw new TripError(400, "invalid_trip", parsed.error.issues[0]?.message ?? "Invalid trip.");
  return parsed.data;
}

/**
 * Creates a trip. Refuses with 429 once the site has started `CREATES_PER_HOUR`
 * trips in the last hour, so a script hammering the landing page can't fill
 * the database between nightly cleanups.
 */
export async function createTrip(d: Db, input: unknown, opts: { origin?: "demo" | "api"; now?: Date } = {}): Promise<Trip> {
  const data = parse(input);
  const now = opts.now ?? new Date();
  const [recent] = await d
    .select({ n: count() })
    .from(trips)
    .where(gte(trips.createdAt, new Date(now.getTime() - 3600_000)));
  if ((recent?.n ?? 0) >= CREATES_PER_HOUR) throw new TripError(429, "busy", "Lots of people are starting trips right now. Try again in a few minutes.");
  const [row] = await d
    .insert(trips)
    .values({ id: newId(12), shareId: newId(9), data, version: 1, origin: opts.origin ?? "demo", createdAt: now, updatedAt: now })
    .returning();
  return toTrip(row)!;
}

export async function getTrip(d: Db, id: string): Promise<Trip | null> {
  const [row] = await d.select().from(trips).where(eq(trips.id, id)).limit(1);
  return toTrip(row);
}

export async function getShared(d: Db, shareId: string): Promise<Trip | null> {
  const [row] = await d.select().from(trips).where(eq(trips.shareId, shareId)).limit(1);
  return toTrip(row);
}

/**
 * Saves only if nobody else saved since `baseVersion`. Two tabs, or two people
 * with the edit link, can't silently overwrite each other; the loser gets the
 * current trip back and decides what to do.
 *
 * The check and the write are one `UPDATE ... WHERE version = $base`. Under
 * Postgres's default isolation a second concurrent update waits for the first
 * to commit, then re-checks the WHERE clause against the new row, finds the
 * version moved on, and updates nothing. So exactly one of any number of
 * saves based on the same version wins.
 */
export async function saveTrip(d: Db, id: string, baseVersion: number, input: unknown, now = new Date()): Promise<Trip> {
  const data = parse(input);
  const [row] = await d
    .update(trips)
    .set({ data, version: sql`${trips.version} + 1`, updatedAt: now })
    .where(and(eq(trips.id, id), eq(trips.version, baseVersion)))
    .returning();
  if (row) return toTrip(row)!;
  const current = await getTrip(d, id);
  if (!current) throw new TripError(404, "not_found", "That trip doesn't exist.");
  throw new TripError(409, "conflict", "This trip was changed somewhere else since you opened it.", current);
}

/**
 * Nightly cleanup for the public demo. Deletes demo copies nobody ever
 * changed after `UNTOUCHED_DEMO_DAYS`, and any trip not saved for
 * `RETENTION_DAYS`. Idempotent: running it twice deletes nothing more.
 */
export async function cleanupTrips(d: Db, now = new Date()): Promise<{ deleted: number }> {
  const day = 86_400_000;
  const rows = await d
    .delete(trips)
    .where(
      or(
        and(eq(trips.origin, "demo"), eq(trips.version, 1), lt(trips.createdAt, new Date(now.getTime() - UNTOUCHED_DEMO_DAYS * day))),
        lt(trips.updatedAt, new Date(now.getTime() - RETENTION_DAYS * day)),
      ),
    )
    .returning({ id: trips.id });
  return { deleted: rows.length };
}
