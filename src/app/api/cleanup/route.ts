import { handleSchedule } from "@vercel/schedules";
import { db } from "@/lib/db";
import { cleanupTrips } from "@/lib/store";

export const dynamic = "force-dynamic";

/**
 * Nightly cleanup, run by the Vercel schedule "cleanup" in vercel.json at
 * 03:30 India time. The function has the `schedule/v1beta` trigger, so it is
 * private: only Vercel's scheduler can invoke it.
 *
 * Deletes demo copies nobody changed and trips nobody has saved for a month
 * (see src/lib/policy.ts). Safe to run more than once.
 */
export const POST = handleSchedule(async (metadata) => {
  const { deleted } = await cleanupTrips(db());
  console.log(`[wander] ${metadata.name} ${metadata.executionId}: deleted ${deleted} trips`);
});
