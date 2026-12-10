import Link from "next/link";
import { DAY_HEX } from "@/lib/format";
import { RETENTION_DAYS } from "@/lib/policy";

const BOARD: Array<[string, number, string, string]> = [
  ["8:47", 0, "Rawat Mishthan Bhandar", "pyaaz kachori"],
  ["10:08", 0, "Amber Fort", "2 h 30 min"],
  ["12:42", 0, "Panna Meena ka Kund", "4 min walk"],
  ["9:00", 1, "Hawa Mahal", "opens at 9"],
  ["9:52", 1, "City Palace", "7 min walk"],
  ["2:11", 1, "Bapu Bazaar", "closed Sundays"],
  ["5:00", 2, "Chokhi Dhani", "dinner"],
];

export default async function Home({ searchParams }: { searchParams: Promise<{ busy?: string }> }) {
  const { busy } = await searchParams;
  return (
    <main className="landing">
      <div className="landing-copy">
        <Link className="brand" href="/">
          Wander<span>.</span>
        </Link>
        <h1>Plan the day, not just the list.</h1>
        <p>
          Drag places into days and Wander works out the timetable: when you leave, how long the ride takes, when you&apos;ll wait for a gate to open, and which
          bazaar is shut on Sundays. It keeps a running budget for the whole trip.
        </p>
        <ul className="points">
          <li>
            <span className="k">1</span>
            <span>
              <b>Every day drawn to scale.</b> Long visits look long, long rides look like empty track.
            </span>
          </li>
          <li>
            <span className="k">2</span>
            <span>
              <b>Opening hours checked against the date.</b> Closed days, late arrivals and split hours are flagged on the stop.
            </span>
          </li>
          <li>
            <span className="k">3</span>
            <span>
              <b>Reorder in one tap.</b> It finds the order that gets you back to the hotel earliest.
            </span>
          </li>
        </ul>
        {busy && (
          <p className="notice" role="status">
            Lots of people are starting trips right now. Try again in a few minutes.
          </p>
        )}
        <form action="/api/trips" method="post">
          <button className="btn btn-pink cta">Plan three days in Jaipur</button>
        </form>
        <p className="small">
          You get your own copy of a half-planned trip, no sign-up. The page you land on is your edit link; a separate read-only link is there to share. Trips
          nobody changes for {RETENTION_DAYS} days are deleted.
        </p>
      </div>
      <figure className="landing-board" aria-label="Example timetable">
        <div className="board-head">Example: what Wander shows you</div>
        {BOARD.map(([t, d, name, note], i) => (
          <div key={name}>
            {(i === 0 || BOARD[i - 1]![1] !== d) && (
              <div className="board-head" style={{ marginTop: i ? 18 : 0 }}>
                Day {d + 1}, {["Saturday", "Sunday", "Monday"][d]}
              </div>
            )}
            <div className="board-row">
              <span className="t">{t}</span>
              <span className="d" style={{ background: DAY_HEX[d] }} aria-hidden />
              <span>{name}</span>
              <span className={`m${note.startsWith("closed") ? " bad" : ""}`}>{note}</span>
            </div>
          </div>
        ))}
      </figure>
    </main>
  );
}
