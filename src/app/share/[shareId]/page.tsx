import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { CSSProperties } from "react";
import { DAY_COLORS, dayLabel, duration, rupees } from "@/lib/format";
import { fmt } from "@/lib/schedule";
import { db, getShared } from "@/lib/store";
import { planTrip } from "@/lib/trip";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ shareId: string }> }): Promise<Metadata> {
  const t = getShared(db(), (await params).shareId);
  return { title: t?.title ?? "Trip", robots: { index: false } };
}

/** The read-only itinerary: a plain list that prints well and works without JavaScript. */
export default async function SharePage({ params }: { params: Promise<{ shareId: string }> }) {
  const t = getShared(db(), (await params).shareId);
  if (!t) notFound();
  const plan = planTrip(t);
  return (
    <main className="share-page">
      <a className="brand" href="/">
        Wander<span>.</span>
      </a>
      <h1>{t.title}</h1>
      <p style={{ color: "var(--ink-2)", margin: 0 }}>
        {t.days.length} days from {dayLabel(t.startDate)}, {t.travellers} {t.travellers === 1 ? "person" : "people"}. About {rupees(plan.spend.totalPaise)} in entry fees, meals and fares.
      </p>
      {plan.days.map((d) => (
        <section className="itin-day" key={d.index} style={{ "--c": DAY_COLORS[d.index] } as CSSProperties}>
          <h2>
            Day {d.index + 1}, {dayLabel(d.date)}
          </h2>
          {d.schedule.stops.length === 0 ? (
            <p style={{ color: "var(--muted)" }}>A free day.</p>
          ) : (
            <ol>
              {d.schedule.stops.map((s) => (
                <li key={s.place.id}>
                  <span className="num" style={{ fontWeight: 700 }}>
                    {fmt(s.start)} – {fmt(s.end)}
                  </span>
                  <div>
                    <b>{s.place.name}</b>
                    <div style={{ fontSize: 14, color: "var(--ink-2)" }}>
                      {s.place.blurb} {s.leg.minutes ? `${duration(s.leg.minutes)} ${s.leg.mode === "walk" ? "walk" : "ride"} from the previous stop.` : ""}
                    </div>
                    {s.issues
                      .filter((i) => i.kind !== "wait")
                      .map((i) => (
                        <div key={i.kind} style={{ color: "var(--problem)", fontWeight: 600, fontSize: 14 }}>
                          {i.message}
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
