import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Editor } from "@/components/Editor";
import { db, getTrip } from "@/lib/store";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Your trip", robots: { index: false } };

export default async function TripPage({ params }: { params: Promise<{ id: string }> }) {
  const trip = getTrip(db(), (await params).id);
  if (!trip) notFound();
  return <Editor initial={trip} />;
}
