import { index, integer, jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";

/**
 * One row per trip. The plan itself (title, dates, days of place ids) is a
 * JSON document validated by `TripInput` on every write; `version` is the
 * optimistic-concurrency counter the editor sends back with each save.
 */
export const trips = pgTable(
  "trips",
  {
    /** Edit id: knowing it is what lets you edit. */
    id: text("id").primaryKey(),
    /** Read-only share id. Different from the edit id, so a share link can't edit. */
    shareId: text("share_id").notNull().unique(),
    data: jsonb("data").notNull(),
    version: integer("version").notNull().default(1),
    /** "demo" for copies started from the landing page, "api" for trips posted as JSON. */
    origin: text("origin").notNull().default("demo"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("trips_updated_at_idx").on(t.updatedAt), index("trips_created_at_idx").on(t.createdAt)],
);
