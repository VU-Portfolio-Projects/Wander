"use client";

import { useEffect, useRef, useState } from "react";
import type * as Leaflet from "leaflet";
import { HOTEL, type Place } from "@/lib/places";
import { DAY_HEX, DAY_INK, dayLabel } from "@/lib/format";

interface MapDay {
  index: number;
  date: string;
  places: Place[];
}

const TILE_URL = process.env.NEXT_PUBLIC_TILE_URL ?? "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const TILE_ATTRIBUTION = process.env.NEXT_PUBLIC_TILE_ATTRIBUTION ?? '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

/**
 * Leaflet map of the plan: the hotel, every stop numbered in its day's colour,
 * and each day's order joined up. Lines are straight between stops (they show
 * order, not the road). If the background tiles can't load, the stops and
 * lines still draw and a note says what's missing.
 */
export function TripMap({ days, focus }: { days: MapDay[]; focus: string | null }) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<Leaflet.Map | null>(null);
  const L = useRef<typeof Leaflet | null>(null);
  const layer = useRef<Leaflet.LayerGroup | null>(null);
  const markers = useRef(new Map<string, Leaflet.Marker>());
  /** Re-measures and re-frames the map; called when it comes back on screen after being hidden. */
  const refit = useRef<(() => void) | null>(null);
  const [ready, setReady] = useState(false);
  const [tiles, setTiles] = useState<"loading" | "ok" | "failed">("loading");
  const [hidden, setHidden] = useState<Set<number>>(new Set());

  // Leaflet and the tiles load only once the map is (nearly) on screen: on a
  // phone it sits behind the "Map & budget" tab, and every tile not fetched is
  // load OpenStreetMap's volunteers don't carry.
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const node = el.current;
    if (!node) return;
    if (typeof IntersectionObserver === "undefined") return setVisible(true);
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        setVisible(true);
        refit.current?.();
      },
      { rootMargin: "200px" },
    );
    io.observe(node);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    void import("leaflet").then((mod) => {
      if (cancelled || !el.current || map.current) return;
      const Lf = (mod as unknown as { default?: typeof Leaflet }).default ?? (mod as unknown as typeof Leaflet);
      L.current = Lf;
      const m = Lf.map(el.current, { zoomControl: true, attributionControl: true, scrollWheelZoom: false }).setView([HOTEL.lat, HOTEL.lng], 12);
      let loaded = 0;
      let failed = 0;
      // OSM's tile policy asks for a Referer; send the origin only, never the edit link in the path.
      Lf.tileLayer(TILE_URL, { attribution: TILE_ATTRIBUTION, maxZoom: 18, referrerPolicy: "strict-origin-when-cross-origin" })
        .on("tileload", () => {
          loaded++;
          setTiles("ok");
        })
        .on("tileerror", () => {
          failed++;
          if (loaded === 0 && failed >= 2) setTiles("failed");
        })
        .addTo(m);
      layer.current = Lf.layerGroup().addTo(m);
      map.current = m;
      setReady(true);
    });
    return () => {
      cancelled = true;
      map.current?.remove();
      map.current = null;
    };
  }, [visible]);

  // Redraw the plan whenever it changes.
  const signature = JSON.stringify(days.map((d) => [d.index, d.places.map((p) => p.id)])) + [...hidden].join();
  useEffect(() => {
    const Lf = L.current;
    const m = map.current;
    const g = layer.current;
    if (!ready || !Lf || !m || !g) return;
    g.clearLayers();
    markers.current.clear();
    const pts: Leaflet.LatLngExpression[] = [[HOTEL.lat, HOTEL.lng]];
    for (const d of days) {
      if (hidden.has(d.index) || d.places.length === 0) continue;
      const color = DAY_HEX[d.index % DAY_HEX.length]!;
      const line: Leaflet.LatLngExpression[] = [[HOTEL.lat, HOTEL.lng], ...d.places.map((p) => [p.lat, p.lng] as [number, number]), [HOTEL.lat, HOTEL.lng]];
      Lf.polyline(line, { color, weight: 3, opacity: 0.85, dashArray: "6 6" }).addTo(g);
      d.places.forEach((p, i) => {
        pts.push([p.lat, p.lng]);
        const mk = Lf.marker([p.lat, p.lng], {
          icon: Lf.divIcon({ className: "", html: `<div class="pin" style="background:${color};color:${DAY_INK[d.index % DAY_INK.length]}">${i + 1}</div>`, iconSize: [24, 24], iconAnchor: [12, 12] }),
          title: `Day ${d.index + 1}, stop ${i + 1}: ${p.name}`,
          keyboard: false,
        })
          .bindTooltip(`Day ${d.index + 1} · ${i + 1}. ${p.name}`, { direction: "top", offset: [0, -12] })
          .addTo(g);
        markers.current.set(p.id, mk);
      });
    }
    Lf.marker([HOTEL.lat, HOTEL.lng], { icon: Lf.divIcon({ className: "", html: `<div class="pin hotel">H</div>`, iconSize: [24, 24], iconAnchor: [12, 12] }), title: "Your hotel", keyboard: false })
      .bindTooltip("Your hotel", { direction: "top", offset: [0, -12] })
      .addTo(g);
    refit.current = () => {
      m.invalidateSize();
      // A hidden map has no size; framing it then would zoom out to the world.
      if (pts.length > 1 && m.getSize().x > 0) m.fitBounds(Lf.latLngBounds(pts), { padding: [28, 28], maxZoom: 14 });
    };
    refit.current();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, signature]);

  useEffect(() => {
    if (!focus) return;
    const mk = markers.current.get(focus);
    mk?.openTooltip();
    return () => {
      mk?.closeTooltip();
    };
  }, [focus]);

  const summary = days
    .filter((d) => d.places.length)
    .map((d) => `Day ${d.index + 1}: ${d.places.map((p) => p.name).join(", ")}`)
    .join(". ");

  return (
    <figure className="map-figure">
      <div className="map-frame">
        {/* Leaflet owns this element's children, so React renders nothing inside it. */}
        <div className="map" ref={el} aria-describedby="map-summary" />
        {tiles === "failed" && (
          <div className="map-fallback" role="status">
            The map background couldn&apos;t load, so only your stops and routes are shown.
          </div>
        )}
      </div>
      <figcaption id="map-summary" className="vh">
        Map of the plan. {summary || "Nothing planned yet."}
      </figcaption>
      <div className="legend" role="group" aria-label="Show or hide days on the map">
        {days.map((d) => (
          <button
            key={d.index}
            aria-pressed={!hidden.has(d.index)}
            onClick={() => {
              const n = new Set(hidden);
              if (n.has(d.index)) n.delete(d.index);
              else n.add(d.index);
              setHidden(n);
            }}
          >
            <span className="dot" style={{ background: DAY_HEX[d.index % DAY_HEX.length] }} />
            Day {d.index + 1}, {dayLabel(d.date)}
          </button>
        ))}
      </div>
      <p className="map-note">Dashed lines show the order of stops, not the road you&apos;ll take.</p>
    </figure>
  );
}
