import { NextResponse, type NextRequest } from "next/server";
import { demoTrip } from "@/lib/demo";
import { db } from "@/lib/db";
import { TripError, createTrip } from "@/lib/store";

export const dynamic = "force-dynamic";

/**
 * Creates a trip. The landing page's form post (no body) gives the visitor
 * their own copy of the demo trip and redirects to its edit link. A JSON body
 * creates that trip instead.
 */
export async function POST(req: NextRequest) {
  const isForm = (req.headers.get("content-type") ?? "").includes("form");
  const json = isForm ? null : await req.json().catch(() => null);
  const body = json ?? demoTrip();
  try {
    const trip = await createTrip(db(), body, { origin: json ? "api" : "demo" });
    if (isForm) return NextResponse.redirect(new URL(`/trip/${trip.id}`, req.url), 303);
    return NextResponse.json(trip, { status: 201 });
  } catch (e) {
    if (e instanceof TripError) {
      if (isForm && e.status === 429) return NextResponse.redirect(new URL("/?busy=1", req.url), 303);
      return NextResponse.json({ error: { code: e.code, message: e.message } }, { status: e.status });
    }
    throw e;
  }
}
