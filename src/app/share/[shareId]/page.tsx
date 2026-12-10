import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache, type CSSProperties } from "react";
import { db } from "@/lib/db";
import { DAY_COLORS, dayLabel, duration, rupees } from "@/lib/format";
import { fmt } from "@/lib/schedule";
import { getShared } from "@/lib/store";
import { planTrip } from "@/lib/trip";

export const dynamic = "force-dynamic";

// Metadata and the page both need the trip; load it once per request.
const load = cache((shareId: string) => getShared(db(), shareId));

export async function generateMetadata({ params }: { params: Promise<{ shareId: string }> }): Promise<Metadata> {
  const t = await load((await params).shareId);
  return { title: t?.title ?? "Trip", robots: { index: false } };
}

/** The read-only itinerary: a plain list that prints well and works without JavaScript. */
export default async function SharePage({ params }: { params: Promise<{ shareId: string }> }) {
  const t = await load((await params).shareId);
  if (!t) notFound();
  const plan = planTrip(t);
  return (
    <main className="share-page">
      <Link className="brand" href="/">
        Wander<span>.</span>
      </Link>
      <h1>{t.title}</h1>
      <p className="lede">
        {t.days.length} {t.days.length === 1 ? "day" : "days"} from {dayLabel(t.startDate)}, {t.travellers} {t.travellers === 1 ? "person" : "people"}. About{" "}
        {rupees(plan.spend.totalPaise)} in entry fees, meals and fares.
      </p>
      <span className="readonly">Read-only itinerary</span>
      {plan.days.map((d) => (
        <section className="itin-day" key={d.index} style={{ "--c": DAY_COLORS[d.index] } as CSSProperties}>
          <h2>
            Day {d.index + 1}, {dayLabel(d.date)}
          </h2>
          {d.schedule.stops.length === 0 ? (
            <p className="free">A free day.</p>
          ) : (
            <ol>
              {d.schedule.stops.map((s, i) => (
                <li key={s.place.id}>
                  <span className="num" style={{ fontWeight: 700 }}>
                    {fmt(s.start)} – {fmt(s.end)}
                  </span>
                  <div>
                    <b>{s.place.name}</b>
                    <div className="blurb">
                      {s.place.blurb} {s.leg.minutes ? `${duration(s.leg.minutes)} ${s.leg.mode === "walk" ? "walk" : "ride"} from ${i === 0 ? "the hotel" : "the previous stop"}.` : ""}
                    </div>
                    {s.issues
                      .filter((x) => x.kind !== "wait")
                      .map((x) => (
                        <div key={x.kind} className="issue">
                          {x.message}
                        </div>
                      ))}
                  </div>
                </li>
              ))}
              <li>
                <span className="num" style={{ fontWeight: 700 }}>
                  {fmt(d.schedule.backAt)}
                </span>
                <span>Back at the hotel</span>
              </li>
            </ol>
          )}
        </section>
      ))}
      <p className="fineprint" style={{ marginTop: 24 }}>
        Opening hours and fees are indicative. Check before you go.
      </p>
    </main>
  );
}
