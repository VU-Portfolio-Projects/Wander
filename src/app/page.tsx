import { DAY_HEX } from "@/lib/format";

const BOARD: Array<[string, number, string, string]> = [
  ["8:47", 0, "Rawat Mishthan Bhandar", "pyaaz kachori"],
  ["10:08", 0, "Amber Fort", "2 h 30 min"],
  ["12:42", 0, "Panna Meena ka Kund", "4 min walk"],
  ["9:00", 1, "Hawa Mahal", "opens at 9"],
  ["9:52", 1, "City Palace", "7 min walk"],
  ["2:11", 1, "Bapu Bazaar", "closed Sundays"],
  ["5:00", 2, "Chokhi Dhani", "dinner"],
];

export default function Home() {
  return (
    <main className="landing">
      <div className="landing-copy">
        <a className="brand" href="/">
          Wander<span style={{ color: "var(--pink)" }}>.</span>
        </a>
        <h1>Plan the day, not just the list.</h1>
        <p>
          Drag places into days and Wander works out the timetable: when you leave, how long the ride takes, when you'll wait for a gate to open, and which
          bazaar is shut on Sundays. It also keeps a running budget for the whole trip.
        </p>
        <form action="/api/trips" method="post">
          <button className="btn btn-pink" style={{ minHeight: 50, padding: "0 22px", fontSize: 16 }}>
            Plan three days in Jaipur
          </button>
        </form>
        <p style={{ fontSize: 14, color: "var(--muted)" }}>Starts you off with a half-planned trip. No sign-up; the link you land on is yours to edit.</p>
      </div>
      <div className="landing-board" aria-label="Example timetable">
        <div className="board-head">Example: what Wander shows you</div>
        {BOARD.map(([t, d, name, note], i) => (
          <div key={name}>
            {(i === 0 || BOARD[i - 1]![1] !== d) && <div className="board-head" style={{ marginTop: i ? 18 : 0 }}>Day {d + 1}, {["Saturday", "Sunday", "Monday"][d]}</div>}
          <div className="board-row">
            <span className="t">{t}</span>
            <span className="d" style={{ background: DAY_HEX[d] }} aria-label={`Day ${d + 1}`} />
            <span>{name}</span>
            <span className="m" style={note.startsWith("closed") ? { color: "#ff8f86" } : undefined}>
              {note}
            </span>
          </div>
          </div>
        ))}
      </div>
    </main>
  );
}
