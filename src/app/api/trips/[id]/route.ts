import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { TripError, getTrip, saveTrip } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const t = await getTrip(db(), (await params).id);
  if (!t) return NextResponse.json({ error: { code: "not_found", message: "That trip doesn't exist." } }, { status: 404 });
  return NextResponse.json(t);
}

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const body = (await req.json().catch(() => null)) as { version?: number; trip?: unknown } | null;
  try {
    if (!body || typeof body.version !== "number") throw new TripError(400, "invalid_request", "Send the version you're editing.");
    return NextResponse.json(await saveTrip(db(), (await params).id, body.version, body.trip));
  } catch (e) {
    if (e instanceof TripError) return NextResponse.json({ error: { code: e.code, message: e.message, current: e.current } }, { status: e.status });
    throw e;
  }
}
