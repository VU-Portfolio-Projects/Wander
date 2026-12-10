import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Editor } from "@/components/Editor";
import { db } from "@/lib/db";
import { getTrip } from "@/lib/store";

export const dynamic = "force-dynamic";
// Tile servers get the site's origin as Referer (OSM's policy asks for one) but
// never the path, which is the edit link.
export const metadata: Metadata = { title: "Your trip", robots: { index: false }, referrer: "strict-origin-when-cross-origin" };

export default async function TripPage({ params }: { params: Promise<{ id: string }> }) {
  const trip = await getTrip(db(), (await params).id);
  if (!trip) notFound();
  return <Editor initial={trip} />;
}
