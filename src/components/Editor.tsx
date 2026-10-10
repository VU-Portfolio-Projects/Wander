"use client";

import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCorners,
  pointerWithin,
  type CollisionDetection,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { DAY_COLORS, dayLabel, duration, rupees } from "@/lib/format";
import { CATEGORY_LABEL, PLACES, PLACE_BY_ID, type Category, type Place } from "@/lib/places";
import { fmt, optimiseDay, scheduleDay, type Stop } from "@/lib/schedule";
import { MAX_DAYS, movePlace, planTrip, type Trip, type TripInput } from "@/lib/trip";
import { TripMap } from "./TripMap";

const K = 1.25; // px per minute, matches --px-per-min

/**
 * With a pointer, drop where the pointer is: on a stop if it's over one,
 * otherwise on the day it's over. Keyboard dragging has no pointer, so it
 * falls back to the nearest target.
 */
const collision: CollisionDetection = (args) => {
  const hits = pointerWithin(args);
  if (hits.length) return [...hits].sort((a, b) => Number(String(b.id).startsWith("s:")) - Number(String(a.id).startsWith("s:")));
  return closestCorners(args);
};
const HEAD_H = 150;
const CATS = Object.keys(CATEGORY_LABEL) as Category[];

type Save = { state: "saved" | "saving" | "error" | "conflict"; at?: Date; message?: string; theirs?: Trip };

const toInput = (t: Trip): TripInput => ({ title: t.title, startDate: t.startDate, dayStartMin: t.dayStartMin, travellers: t.travellers, budgetPaise: t.budgetPaise, days: t.days });

export function Editor({ initial }: { initial: Trip }) {
  const [trip, setTrip] = useState<TripInput>(toInput(initial));
  const [version, setVersion] = useState(initial.version);
  const [save, setSave] = useState<Save>({ state: "saved", at: new Date(initial.updatedAt) });
  const [history, setHistory] = useState<string[][][]>([]);
  const [toast, setToast] = useState<{ text: string; undo?: string[][] } | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [focus, setFocus] = useState<string | null>(null);
  const dirty = useRef(false);
  const plan = useMemo(() => planTrip(trip), [trip]);
  const dayOf = useMemo(() => {
    const m = new Map<string, number>();
    trip.days.forEach((d, i) => d.forEach((id) => m.set(id, i)));
    return m;
  }, [trip.days]);

  // ---- editing --------------------------------------------------------------
  const update = useCallback((patch: Partial<TripInput>) => {
    dirty.current = true;
    setTrip((t) => ({ ...t, ...patch }));
  }, []);
  const setDays = useCallback(
    (days: string[][], message?: string) => {
      setHistory((h) => [...h.slice(-29), trip.days]);
      update({ days });
      if (message) setToast({ text: message, undo: trip.days });
    },
    [trip.days, update],
  );
  const undo = useCallback(() => {
    setHistory((h) => {
      const prev = h[h.length - 1];
      if (prev) update({ days: prev });
      return h.slice(0, -1);
    });
    setToast(null);
  }, [update]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement)?.closest("input, select, textarea");
      if (!typing && (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        undo();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [undo]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(t);
  }, [toast]);

  // ---- saving: debounced, with a version check --------------------------------
  const persist = useCallback(
    async (body: TripInput, base: number) => {
      setSave({ state: "saving" });
      try {
        const res = await fetch(`/api/trips/${initial.id}`, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ version: base, trip: body }) });
        const json = await res.json();
        if (res.ok) {
          setVersion(json.version);
          setSave({ state: "saved", at: new Date() });
        } else if (res.status === 409) {
          setSave({ state: "conflict", theirs: json.error.current });
        } else {
          setSave({ state: "error", message: json.error?.message ?? "Couldn't save." });
        }
      } catch {
        setSave({ state: "error", message: "You're offline. Changes will save when you reconnect." });
      }
    },
    [initial.id],
  );
  useEffect(() => {
    if (!dirty.current || save.state === "conflict") return;
    const t = setTimeout(() => void persist(trip, version), 700);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trip]);
  useEffect(() => {
    if (save.state !== "error") return;
    const t = setTimeout(() => void persist(trip, version), 5000);
    const online = () => void persist(trip, version);
    window.addEventListener("online", online);
    return () => {
      clearTimeout(t);
      window.removeEventListener("online", online);
    };
  }, [save.state, persist, trip, version]);

  // ---- drag and drop -------------------------------------------------------------
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const placeOf = (dndId: string) => PLACE_BY_ID.get(dndId.slice(2));
  const where = (overId: string): { day: number; index: number } | null => {
    if (overId.startsWith("day:")) {
      const day = Number(overId.slice(4));
      return { day, index: trip.days[day]?.length ?? 0 };
    }
    if (overId.startsWith("s:")) {
      const id = overId.slice(2);
      const day = dayOf.get(id);
      if (day == null) return null;
      return { day, index: trip.days[day]!.indexOf(id) };
    }
    return null;
  };
  const onDragEnd = (e: DragEndEvent) => {
    setDragId(null);
    if (!e.over) return;
    const p = placeOf(String(e.active.id));
    const to = where(String(e.over.id));
    if (!p || !to) return;
    const from = dayOf.get(p.id);
    if (from === to.day && trip.days[from]![to.index] === p.id) return;
    setDays(movePlace(trip.days, p.id, to.day, to.index));
  };
  const announcements: Announcements = {
    onDragStart: ({ active }) => `Picked up ${placeOf(String(active.id))?.name}. Use arrow keys to move, space to drop, escape to cancel.`,
    onDragOver: ({ active, over }) => {
      const to = over ? where(String(over.id)) : null;
      return to ? `${placeOf(String(active.id))?.name} is over day ${to.day + 1}, position ${to.index + 1}.` : `${placeOf(String(active.id))?.name} is not over a day.`;
    },
    onDragEnd: ({ active, over }) => {
      const to = over ? where(String(over.id)) : null;
      return to ? `Moved ${placeOf(String(active.id))?.name} to day ${to.day + 1}, position ${to.index + 1}.` : `${placeOf(String(active.id))?.name} was dropped and not moved.`;
    },
    onDragCancel: ({ active }) => `Cancelled. ${placeOf(String(active.id))?.name} was not moved.`,
  };

  const lastHour = Math.max(19, ...plan.days.map((d) => Math.ceil(d.schedule.backAt / 60)));
  const firstHour = Math.floor(trip.dayStartMin / 60);
  const dragged = dragId ? placeOf(dragId) : null;
  const shareUrl = typeof window === "undefined" ? `/share/${initial.shareId}` : `${window.location.origin}/share/${initial.shareId}`;

  return (
    <div>
      <header className="top">
        <a className="brand" href="/">
          Wander<span>.</span>
        </a>
        <label className="vh" htmlFor="title">
          Trip name
        </label>
        <input id="title" className="title-input" value={trip.title} maxLength={60} size={Math.max(8, trip.title.length + 1)} onChange={(e) => update({ title: e.target.value })} />
        <div className="settings">
          <label>
            From
            <input type="date" value={trip.startDate} onChange={(e) => e.target.value && update({ startDate: e.target.value })} />
          </label>
          <label>
            Days
            <select
              value={trip.days.length}
              onChange={(e) => {
                const n = Number(e.target.value);
                const days = trip.days.slice(0, n);
                while (days.length < n) days.push([]);
                const dropped = trip.days.slice(n).flat().length;
                setDays(days, dropped ? `Removed ${trip.days.length - n} day${trip.days.length - n > 1 ? "s" : ""} and ${dropped} stop${dropped > 1 ? "s" : ""}.` : undefined);
              }}
            >
              {Array.from({ length: MAX_DAYS }, (_, i) => (
                <option key={i} value={i + 1}>
                  {i + 1}
                </option>
              ))}
            </select>
          </label>
          <label>
            Leave at
            <select value={trip.dayStartMin} onChange={(e) => update({ dayStartMin: Number(e.target.value) })}>
              {Array.from({ length: 13 }, (_, i) => 6 * 60 + i * 30).map((m) => (
                <option key={m} value={m}>
                  {fmt(m)}
                </option>
              ))}
            </select>
          </label>
          <label>
            People
            <input type="number" min={1} max={12} value={trip.travellers} onChange={(e) => update({ travellers: Math.max(1, Math.min(12, Number(e.target.value) || 1)) })} />
          </label>
          <label>
            Budget ₹
            <input
              type="number"
              min={0}
              step={500}
              style={{ width: 90 }}
              value={Math.round(trip.budgetPaise / 100)}
              onChange={(e) => update({ budgetPaise: Math.max(0, Math.round(Number(e.target.value) || 0)) * 100 })}
            />
          </label>
        </div>
        <span className={`save-state${save.state === "error" || save.state === "conflict" ? " bad" : ""}`} role="status" aria-live="polite">
          {save.state === "saving" ? "Saving…" : save.state === "saved" ? "All changes saved" : save.state === "error" ? save.message : "Not saved"}
        </span>
      </header>

      {save.state === "conflict" && save.theirs && (
        <div className="banner" role="alert">
          <b>This trip was changed in another tab or by someone else with the link.</b>
          <button
            className="btn btn-quiet btn-s"
            onClick={() => {
              setTrip(toInput(save.theirs!));
              setVersion(save.theirs!.version);
              dirty.current = false;
              setSave({ state: "saved", at: new Date() });
            }}
          >
            Use their version
          </button>
          <button className="btn btn-s" onClick={() => void persist(trip, save.theirs!.version)}>
            Keep mine
          </button>
        </div>
      )}

      <DndContext
        sensors={sensors}
        collisionDetection={collision}
        onDragStart={(e: DragStartEvent) => setDragId(String(e.active.id))}
        onDragCancel={() => setDragId(null)}
        onDragEnd={onDragEnd}
        accessibility={{ announcements, screenReaderInstructions: { draggable: "To move a place, press space or enter, use the arrow keys to choose where it goes, then press space or enter again. Each place also has a menu of move options." } }}
      >
        <div className="workspace">
          <Library dayOf={dayOf} days={plan.days.map((d) => d.date)} onAdd={(id, day) => setDays(movePlace(trip.days, id, day, trip.days[day]!.length))} onFocus={setFocus} />

          <div className="board-wrap">
            <div className="board" style={{ "--days": trip.days.length, "--head-h": `${HEAD_H}px`, "--grid-offset": `${((60 - (trip.dayStartMin % 60)) % 60) * K}px` } as CSSProperties}>
              <div className="ruler" aria-hidden style={{ height: HEAD_H + (lastHour * 60 - trip.dayStartMin) * K }}>
                {Array.from({ length: lastHour - firstHour + 1 }, (_, i) => firstHour + i)
                  .filter((h) => h * 60 >= trip.dayStartMin)
                  .map((h) => (
                    <span key={h} style={{ top: HEAD_H + (h * 60 - trip.dayStartMin) * K }}>
                      {fmt(h * 60).replace(":00", "")}
                    </span>
                  ))}
              </div>
              {plan.days.map((d) => (
                <DayColumn
                  key={d.index}
                  day={d}
                  minHeight={(lastHour * 60 - trip.dayStartMin) * K}
                  dayCount={trip.days.length}
                  travellers={trip.travellers}
                  dayStartMin={trip.dayStartMin}
                  onFocus={setFocus}
                  onMove={(id, toDay, index, msg) => setDays(movePlace(trip.days, id, toDay, index), msg)}
                  onReorder={(ids, msg) => {
                    const days = trip.days.map((x, i) => (i === d.index ? ids : x));
                    setDays(days, msg);
                  }}
                />
              ))}
            </div>
          </div>

          <aside className="side" aria-label="Map and budget">
            <section aria-labelledby="map-h">
              <h2 id="map-h">Map</h2>
              <TripMap days={plan.days.map((d) => ({ index: d.index, date: d.date, places: d.schedule.stops.map((s) => s.place) }))} focus={focus} />
            </section>
            <Budget plan={plan} trip={trip} />
            <section aria-labelledby="share-h">
              <h2 id="share-h">Share</h2>
              <div className="share-box">
                <label className="vh" htmlFor="share">
                  Read-only link
                </label>
                <input id="share" readOnly value={shareUrl} onFocus={(e) => e.target.select()} />
                <button
                  className="btn btn-quiet btn-s"
                  onClick={() => {
                    void navigator.clipboard?.writeText(shareUrl).then(
                      () => setToast({ text: "Read-only link copied." }),
                      () => setToast({ text: "Couldn't copy. Select the link and copy it yourself." }),
                    );
                  }}
                >
                  Copy
                </button>
              </div>
              <p className="fineprint">Anyone with this link can see the plan but not change it. Keep this page's address to yourself: it's the edit link.</p>
            </section>
          </aside>
        </div>
        <DragOverlay dropAnimation={null}>{dragged ? <div className="drag-ghost">{dragged.name}</div> : null}</DragOverlay>
      </DndContext>

      {toast && (
        <div role="status" style={{ position: "fixed", left: "50%", bottom: 20, transform: "translateX(-50%)", background: "var(--ink)", color: "#fff", padding: "10px 14px", borderRadius: 8, display: "flex", gap: 14, alignItems: "center", zIndex: 1000, boxShadow: "0 12px 30px -10px rgba(0,0,0,.45)" }}>
          {toast.text}
          {toast.undo && (
            <button className="btn btn-s" style={{ background: "#fff", color: "var(--ink)", borderColor: "#fff" }} onClick={undo}>
              Undo
            </button>
          )}
        </div>
      )}
    </div>
  );
}

// ---- Library --------------------------------------------------------------------

function Library({ dayOf, days, onAdd, onFocus }: { dayOf: Map<string, number>; days: string[]; onAdd: (id: string, day: number) => void; onFocus: (id: string | null) => void }) {
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<Category | null>(null);
  const list = PLACES.filter((p) => (!cat || p.category === cat) && (!q || `${p.name} ${p.area}`.toLowerCase().includes(q.toLowerCase())));
  return (
    <section className="library" aria-labelledby="lib-h">
      <h2 id="lib-h">Places in Jaipur</h2>
      <label className="vh" htmlFor="lib-q">
        Search places
      </label>
      <input id="lib-q" className="search" type="search" placeholder="Search places or areas" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="cats" role="group" aria-label="Filter by type">
        {CATS.map((c) => (
          <button key={c} className="cat" aria-pressed={cat === c} onClick={() => setCat(cat === c ? null : c)}>
            {CATEGORY_LABEL[c]}
          </button>
        ))}
      </div>
      {list.length === 0 && <p style={{ color: "var(--muted)", fontSize: 14 }}>No places match “{q}”.</p>}
      <ul className="lib-list">
        {list.map((p) => (
          <LibraryCard key={p.id} p={p} day={dayOf.get(p.id)} days={days} onAdd={onAdd} onFocus={onFocus} />
        ))}
      </ul>
      <p className="fineprint">Hours and fees are indicative and change often. Check before you go.</p>
    </section>
  );
}

function LibraryCard({ p, day, days, onAdd, onFocus }: { p: Place; day: number | undefined; days: string[]; onAdd: (id: string, day: number) => void; onFocus: (id: string | null) => void }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: `l:${p.id}` });
  const [target, setTarget] = useState("");
  return (
    <li ref={setNodeRef} className={`lib-card${isDragging ? " dragging" : ""}${day != null ? " planned" : ""}`} onMouseEnter={() => onFocus(p.id)} onMouseLeave={() => onFocus(null)}>
      <div>
        <div className="name">{p.name}</div>
      </div>
      <button className="grip" aria-label={`Drag ${p.name} onto a day`} {...attributes} {...listeners}>
        <GripIcon />
      </button>
      <div className="meta">
        {p.area}, about {duration(p.visitMin)}
        {p.feePaise ? `, ${rupees(p.feePaise)} each` : ", free"}
      </div>
      <div className="add">
        {day != null ? (
          <span className="on-day">
            <span className="dot" style={{ background: DAY_COLORS[day] }} />
            On day {day + 1}
          </span>
        ) : (
          <>
            <label className="vh" htmlFor={`add-${p.id}`}>
              Add {p.name} to a day
            </label>
            <select id={`add-${p.id}`} value={target} onChange={(e) => setTarget(e.target.value)}>
              <option value="">Add to…</option>
              {days.map((d, i) => (
                <option key={i} value={i}>
                  Day {i + 1}, {dayLabel(d)}
                </option>
              ))}
            </select>
            <button
              className="btn btn-quiet btn-s"
              disabled={target === ""}
              onClick={() => {
                onAdd(p.id, Number(target));
                setTarget("");
              }}
            >
              Add
            </button>
          </>
        )}
      </div>
    </li>
  );
}

// ---- Day column -------------------------------------------------------------------

interface DayProps {
  day: ReturnType<typeof planTrip>["days"][number];
  minHeight: number;
  dayCount: number;
  travellers: number;
  dayStartMin: number;
  onFocus: (id: string | null) => void;
  onMove: (id: string, toDay: number | null, index: number, message?: string) => void;
  onReorder: (ids: string[], message?: string) => void;
}

function DayColumn({ day, minHeight, dayCount, travellers, dayStartMin, onFocus, onMove, onReorder }: DayProps) {
  const { setNodeRef, isOver } = useDroppable({ id: `day:${day.index}` });
  const s = day.schedule;
  const places = s.stops.map((x) => x.place);
  const ids = places.map((p) => p.id);
  const opts = { weekday: day.weekday, startMin: dayStartMin, travellers };
  const optimised = useMemo(() => optimiseDay(places, opts), [ids.join(), day.weekday, dayStartMin]); // eslint-disable-line react-hooks/exhaustive-deps
  const saving = s.backAt - scheduleDay(optimised, opts).backAt;
  const changed = optimised.some((p, i) => p.id !== ids[i]);
  const color = DAY_COLORS[day.index % DAY_COLORS.length];
  return (
    <section className="day" style={{ "--c": color } as CSSProperties} aria-labelledby={`day-${day.index}`}>
      <header className="day-head">
        <h3 id={`day-${day.index}`}>
          Day {day.index + 1} <small>{dayLabel(day.date)}</small>
        </h3>
        <div className="stats">
          {s.stops.length ? (
            <>
              Back at the hotel by <b className="num">{fmt(s.backAt)}</b>
              <br />
              {duration(s.travelMinutes)} on the road, <b className="num">{rupees(s.fees + s.fares)}</b>
            </>
          ) : (
            "Nothing planned yet"
          )}
        </div>
        {s.issues > 0 && (
          <div className="stats" style={{ color: "var(--problem)", fontWeight: 700 }}>
            {s.issues} problem{s.issues > 1 ? "s" : ""} with opening hours
          </div>
        )}
        <div className="row">
          <button
            className="btn btn-quiet btn-s"
            disabled={!changed}
            onClick={() => onReorder(optimised.map((p) => p.id), s.issues > scheduleDay(optimised, opts).issues ? `Reordered day ${day.index + 1} to fix opening-hours problems.` : `Reordered day ${day.index + 1}: back ${duration(saving)} earlier.`)}
            title={changed ? undefined : "Wander can't find an order that gets you back earlier."}
          >
            {changed ? (saving > 0 && s.issues === scheduleDay(optimised, opts).issues ? `Reorder: back ${duration(saving)} earlier` : "Reorder to fix opening hours") : "Best order already"}
          </button>
        </div>
      </header>
      <div ref={setNodeRef} className={`day-body${isOver ? " over" : ""}`} style={{ minHeight }}>
        <SortableContext id={`day:${day.index}`} items={ids.map((id) => `s:${id}`)} strategy={verticalListSortingStrategy}>
          {s.stops.map((stop, i) => (
            <StopItem
              key={stop.place.id}
              stop={stop}
              n={i + 1}
              prevEnd={i === 0 ? dayStartMin : s.stops[i - 1]!.end}
              first={i === 0}
              last={i === s.stops.length - 1}
              day={day.index}
              dayCount={dayCount}
              onFocus={onFocus}
              onMove={onMove}
              onShift={(by) => {
                const next = [...ids];
                const [x] = next.splice(i, 1);
                next.splice(i + by, 0, x!);
                onReorder(next);
              }}
            />
          ))}
        </SortableContext>
        {s.stops.length > 0 ? (
          <div className="seg" style={{ height: Math.max(16, s.returnLeg.minutes * K) }}>
            {s.returnLeg.minutes * K >= 13 ? `${s.returnLeg.minutes} min back to the hotel, by ${fmt(s.backAt)}` : null}
          </div>
        ) : (
          <div className="empty-day">Drag places here, or use “Add to…” on any place.</div>
        )}
      </div>
    </section>
  );
}

function StopItem({
  stop,
  n,
  prevEnd,
  first,
  last,
  day,
  dayCount,
  onFocus,
  onMove,
  onShift,
}: {
  stop: Stop;
  n: number;
  prevEnd: number;
  first: boolean;
  last: boolean;
  day: number;
  dayCount: number;
  onFocus: (id: string | null) => void;
  onMove: DayProps["onMove"];
  onShift: (by: -1 | 1) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: `s:${stop.place.id}` });
  const [menu, setMenu] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!menu) return;
    const close = (e: MouseEvent) => !menuRef.current?.contains(e.target as Node) && setMenu(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setMenu(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [menu]);
  const travelH = (stop.arrive - prevEnd) * K;
  const waitH = (stop.start - stop.arrive) * K;
  const problems = stop.issues.filter((i) => i.kind !== "wait");
  const p = stop.place;
  return (
    <div ref={setNodeRef} style={{ transform: CSS.Translate.toString(transform), transition }} onMouseEnter={() => onFocus(p.id)} onMouseLeave={() => onFocus(null)}>
      <div className="seg" style={{ height: travelH }} title={`${stop.leg.minutes} min ${stop.leg.mode === "walk" ? "walk" : "by auto or cab"}, ${stop.leg.km.toFixed(1)} km`}>
        {travelH >= 13 ? `${stop.leg.minutes} min ${stop.leg.mode === "walk" ? "walk" : "ride"}${first ? " from the hotel" : ""}` : null}
      </div>
      {waitH > 0 && (
        <div className="seg wait" style={{ height: waitH }}>
          {waitH >= 13 ? `Wait ${stop.start - stop.arrive} min for opening` : null}
        </div>
      )}
      <div
        className={`stop${problems.length ? " problem" : ""}${isDragging ? " dragging" : ""}`}
        style={{ minHeight: Math.max(40, p.visitMin * K) }}
        aria-label={`Stop ${n}: ${p.name}, ${fmt(stop.start)} to ${fmt(stop.end)}${problems.length ? `. Problem: ${problems.map((x) => x.message).join(" ")}` : ""}`}
      >
        <span className="n" aria-hidden>
          {n}
        </span>
        <div style={{ minWidth: 0 }}>
          <div className="name">{p.name}</div>
          <div className="time">
            {fmt(stop.start)} – {fmt(stop.end)}
          </div>
        </div>
        <div className="tools">
          <button className="icon-btn grip" aria-label={`Drag ${p.name}`} {...attributes} {...listeners}>
            <GripIcon />
          </button>
          <button className="icon-btn" aria-label={`More options for ${p.name}`} aria-expanded={menu} onClick={() => setMenu((v) => !v)}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
              <circle cx="5" cy="12" r="2" />
              <circle cx="12" cy="12" r="2" />
              <circle cx="19" cy="12" r="2" />
            </svg>
          </button>
        </div>
        {problems.map((x) => (
          <div className="issue" key={x.kind}>
            {x.message}
          </div>
        ))}
        {menu && (
          <div className="menu" ref={menuRef} role="menu">
            {!first && (
              <button role="menuitem" onClick={() => (onShift(-1), setMenu(false))}>
                Move earlier
              </button>
            )}
            {!last && (
              <button role="menuitem" onClick={() => (onShift(1), setMenu(false))}>
                Move later
              </button>
            )}
            {Array.from({ length: dayCount }, (_, i) => i)
              .filter((i) => i !== day)
              .map((i) => (
                <button role="menuitem" key={i} onClick={() => (onMove(p.id, i, 1e9), setMenu(false))}>
                  Move to day {i + 1}
                </button>
              ))}
            <button role="menuitem" onClick={() => (onMove(p.id, null, 0, `Removed ${p.name}.`), setMenu(false))} style={{ color: "var(--problem)" }}>
              Remove from plan
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

// ---- Budget --------------------------------------------------------------------------

function Budget({ plan, trip }: { plan: ReturnType<typeof planTrip>; trip: TripInput }) {
  const { spend } = plan;
  const pct = trip.budgetPaise ? Math.min(100, (spend.totalPaise / trip.budgetPaise) * 100) : 0;
  const over = trip.budgetPaise > 0 && spend.totalPaise > trip.budgetPaise;
  const rows: Array<[string, number]> = [
    ...(Object.keys(CATEGORY_LABEL) as Category[]).map((c) => [`${CATEGORY_LABEL[c]}`, spend.byCategory[c] ?? 0] as [string, number]),
    ["Autos and cabs (estimate)", spend.faresPaise],
  ];
  return (
    <section aria-labelledby="budget-h">
      <h2 id="budget-h">Budget</h2>
      <div className="budget-total">
        <span className="big">{rupees(spend.totalPaise)}</span>
        <span style={{ color: over ? "var(--problem)" : "var(--ink-2)", fontWeight: over ? 700 : 500, fontSize: 14 }}>
          {trip.budgetPaise ? (over ? `${rupees(spend.overBy)} over your ${rupees(trip.budgetPaise)}` : `${rupees(trip.budgetPaise - spend.totalPaise)} left of ${rupees(trip.budgetPaise)}`) : "No budget set"}
        </span>
      </div>
      {trip.budgetPaise > 0 && (
        <div className="meter" role="meter" aria-valuemin={0} aria-valuemax={trip.budgetPaise / 100} aria-valuenow={spend.totalPaise / 100} aria-label="Planned spend against budget">
          <i className={over ? "over" : undefined} style={{ width: `${pct}%` }} />
        </div>
      )}
      <ul className="budget-rows">
        {rows
          .filter(([, v]) => v > 0)
          .map(([k, v]) => (
            <li key={k}>
              <span>{k}</span>
              <span>{rupees(v)}</span>
            </li>
          ))}
      </ul>
      <p className="fineprint">
        Entry fees and meals for {trip.travellers} {trip.travellers === 1 ? "person" : "people"}, plus estimated fares. Hotels and shopping aren't included.
      </p>
    </section>
  );
}

function GripIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      {[5, 12, 19].map((y) => (
        <g key={y}>
          <circle cx="9" cy={y} r="1.8" />
          <circle cx="15" cy={y} r="1.8" />
        </g>
      ))}
    </svg>
  );
}

