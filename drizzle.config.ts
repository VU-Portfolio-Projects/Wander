import { defineConfig } from "drizzle-kit";

// Migrations live in drizzle/. Apply with `npm run db:migrate` against DATABASE_URL.
export default defineConfig({
  dialect: "postgresql",
  schema: "./db/schema.ts",
  out: "./drizzle",
  dbCredentials: {
    url: process.env.DATABASE_URL!,
  },
});
