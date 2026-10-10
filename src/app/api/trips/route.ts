import { NextResponse, type NextRequest } from "next/server";
import { demoTrip } from "@/lib/demo";
import { TripError, createTrip, db } from "@/lib/store";

export const dynamic = "force-dynamic";

/** Creates a trip. A form post with no body starts the demo trip and redirects to it. */
export async function POST(req: NextRequest) {
  const isForm = (req.headers.get("content-type") ?? "").includes("form");
  const body = isForm ? demoTrip() : await req.json().catch(() => demoTrip());
  try {
    const trip = createTrip(db(), body);
    if (isForm) return NextResponse.redirect(new URL(`/trip/${trip.id}`, req.url), 303);
    return NextResponse.json(trip, { status: 201 });
  } catch (e) {
    if (e instanceof TripError) return NextResponse.json({ error: { code: e.code, message: e.message } }, { status: e.status });
    throw e;
  }
}
