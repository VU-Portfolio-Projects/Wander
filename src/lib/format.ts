const inr = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });
export const rupees = (paise: number) => `₹${inr.format(Math.round(paise / 100))}`;

export const DAY_COLORS = ["var(--day-1)", "var(--day-2)", "var(--day-3)", "var(--day-4)", "var(--day-5)", "var(--day-6)", "var(--day-7)"];
/** Same colours as hex, for the map (Leaflet can't read CSS variables). */
export const DAY_HEX = ["#2a78d6", "#eb6834", "#1baf7a", "#4a3aa7", "#e87ba4", "#008300", "#eda100"];

const dayFmt = new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
export const dayLabel = (iso: string) => dayFmt.format(new Date(`${iso}T00:00:00Z`));

export const duration = (min: number) => (min < 60 ? `${min} min` : `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ""}`);
/** Text colour that reads on each day colour (WCAG AA for the small pin numbers). */
export const DAY_INK = ["#fff", "#16181d", "#16181d", "#fff", "#16181d", "#fff", "#16181d"];
