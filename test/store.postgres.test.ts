import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { demoTrip } from "@/lib/demo";
import { TripError, createTrip, getTrip, saveTrip, type Db } from "@/lib/store";

/**
 * Runs only when TEST_DATABASE_URL points at a real Postgres (locally the
 * Docker container `wander-pg`): PGlite has a single connection, so it can't
 * show what happens when saves really race on separate connections.
 */
const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)("version check on a real Postgres", () => {
  let pool: Pool;
  let db: Db;
  beforeAll(async () => {
    pool = new Pool({ connectionString: url, max: 10 });
    const client = drizzle({ client: pool });
    await migrate(client, { migrationsFolder: "drizzle" });
    db = client as unknown as Db;
  });
  afterAll(async () => {
    await pool?.end();
  });

  it("lets exactly one of ten simultaneous saves of the same version win", async () => {
    const t = await createTrip(db, demoTrip());
    const results = await Promise.allSettled(Array.from({ length: 10 }, (_, i) => saveTrip(db, t.id, 1, { ...demoTrip(), title: `Tab ${i}` })));
    const won = results.filter((r) => r.status === "fulfilled");
    const lost = results.filter((r): r is PromiseRejectedResult => r.status === "rejected");
    expect(won).toHaveLength(1);
    expect(lost).toHaveLength(9);
    for (const r of lost) expect((r.reason as TripError).code).toBe("conflict");
    const final = await getTrip(db, t.id);
    expect(final!.version).toBe(2);
    expect(final!.title).toBe((won[0] as PromiseFulfilledResult<{ title: string }>).value.title);
  });
});
