import { z } from "zod";

const Env = z.object({
  DATABASE_URL: z
    .string({ required_error: "DATABASE_URL is not set. Copy .env.example and point it at a Postgres database." })
    .regex(/^postgres(ql)?:\/\//, "DATABASE_URL must be a postgres:// connection string."),
});

let cached: z.infer<typeof Env> | null = null;

/** Server environment, validated on first use so a missing variable fails with a clear message. */
export function env() {
  if (cached) return cached;
  const parsed = Env.safeParse(process.env);
  if (!parsed.success) throw new Error(parsed.error.issues.map((i) => i.message).join(" "));
  cached = parsed.data;
  return cached;
}
