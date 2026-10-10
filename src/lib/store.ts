import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { randomBytes } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { TripInput, type Trip } from "./trip";

const sqlite = createRequire(import.meta.url)("node:sqlite") as typeof import("node:sqlite");
export type Db = DatabaseSync;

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

export function openDb(path: string): Db {
  if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
  const db = new sqlite.DatabaseSync(path);
  db.exec(`PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS trips (
      id TEXT PRIMARY KEY,
      share_id TEXT NOT NULL UNIQUE,
      data TEXT NOT NULL,
      version INTEGER NOT NULL,
      updated_at TEXT NOT NULL
    );`);
  return db;
}

let shared: Db | null = null;
export const db = () => (shared ??= openDb(process.env.WANDER_DB ?? join(process.cwd(), "data", "wander.db")));

// Unguessable ids: knowing the edit link is what lets you edit.
const newId = (n: number) => randomBytes(n).toString("base64url");

function row(r: Record<string, unknown> | undefined): Trip | null {
  if (!r) return null;
  return { ...(JSON.parse(String(r.data)) as Omit<Trip, "id" | "shareId" | "version" | "updatedAt">), id: String(r.id), shareId: String(r.share_id), version: Number(r.version), updatedAt: String(r.updated_at) };
}

export function createTrip(d: Db, input: unknown, now = new Date()): Trip {
  const parsed = TripInput.safeParse(input);
  if (!parsed.success) throw new TripError(400, "invalid_trip", parsed.error.issues[0]?.message ?? "Invalid trip.");
  const id = newId(12);
  const shareId = newId(9);
  d.prepare("INSERT INTO trips (id, share_id, data, version, updated_at) VALUES (?, ?, ?, 1, ?)").run(id, shareId, JSON.stringify(parsed.data), now.toISOString());
  return getTrip(d, id)!;
}

export const getTrip = (d: Db, id: string) => row(d.prepare("SELECT * FROM trips WHERE id = ?").get(id) as Record<string, unknown> | undefined);
export const getShared = (d: Db, shareId: string) => row(d.prepare("SELECT * FROM trips WHERE share_id = ?").get(shareId) as Record<string, unknown> | undefined);

/**
 * Saves only if nobody else saved since `baseVersion`. Two tabs, or two people
 * with the edit link, can't silently overwrite each other; the loser gets the
 * current trip back and decides what to do.
 */
export function saveTrip(d: Db, id: string, baseVersion: number, input: unknown, now = new Date()): Trip {
  const parsed = TripInput.safeParse(input);
  if (!parsed.success) throw new TripError(400, "invalid_trip", parsed.error.issues[0]?.message ?? "Invalid trip.");
  const r = d.prepare("UPDATE trips SET data = ?, version = version + 1, updated_at = ? WHERE id = ? AND version = ?").run(JSON.stringify(parsed.data), now.toISOString(), id, baseVersion);
  if (r.changes === 0) {
    const current = getTrip(d, id);
    if (!current) throw new TripError(404, "not_found", "That trip doesn't exist.");
    throw new TripError(409, "conflict", "This trip was changed somewhere else since you opened it.", current);
  }
  return getTrip(d, id)!;
}
