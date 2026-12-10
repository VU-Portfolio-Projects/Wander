import "server-only";
import { attachDatabasePool } from "@vercel/functions";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { env } from "./env";
import type { Db } from "./store";

const globalForDb = globalThis as unknown as { __wanderDb?: Db };

/**
 * One small `pg` pool and Drizzle client per server instance. On Vercel,
 * `attachDatabasePool` lets Fluid Compute close idle connections before an
 * instance is suspended. Reads `DATABASE_URL`: Neon's pooled URL in
 * production, the local Docker Postgres in development and local production runs.
 */
export function db(): Db {
  if (globalForDb.__wanderDb) return globalForDb.__wanderDb;
  const pool = new Pool({ connectionString: env().DATABASE_URL, max: 5 });
  attachDatabasePool(pool);
  const client = drizzle({ client: pool });
  globalForDb.__wanderDb = client;
  return client;
}
