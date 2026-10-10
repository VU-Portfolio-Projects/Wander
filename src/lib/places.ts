/**
 * Places in Jaipur. Names, locations and what each place is are real.
 * Opening hours, typical visit lengths and entry fees are indicative (fees
 * shown are for Indian visitors) and change often: check before you go.
 */

export type Category = "sight" | "food" | "shopping" | "nature" | "experience";

/** Minutes after midnight. [600, 1050] means 10:00–17:30. */
export type Window = [number, number];

export interface Place {
  id: string;
  name: string;
  category: Category;
  area: string;
  lat: number;
  lng: number;
  /** Index 0 = Sunday. A day with an empty list is closed. Several windows = split hours. */
  hours: Window[][];
  visitMin: number;
  /** Per person, in paise. */
  feePaise: number;
  blurb: string;
}

const t = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number) as [number, number];
  return h * 60 + m;
};
const w = (open: string, close: string): Window => [t(open), t(close)];
const daily = (...ws: Window[]): Window[][] => Array.from({ length: 7 }, () => ws);
const except = (closed: number[], ...ws: Window[]): Window[][] => Array.from({ length: 7 }, (_, d) => (closed.includes(d) ? [] : ws));
const ALWAYS = daily([0, 24 * 60]);

export const CITY = { name: "Jaipur", state: "Rajasthan", center: { lat: 26.922, lng: 75.82 } };

export const HOTEL: Place = {
  id: "hotel",
  name: "Your hotel",
  category: "experience",
  area: "MI Road",
  lat: 26.9157,
  lng: 75.8074,
  hours: ALWAYS,
  visitMin: 0,
  feePaise: 0,
  blurb: "Every day starts and ends here.",
};

export const PLACES: Place[] = [
  { id: "amber-fort", name: "Amber Fort", category: "sight", area: "Amer", lat: 26.9855, lng: 75.8513, hours: daily(w("08:00", "17:30")), visitMin: 150, feePaise: 100_00, blurb: "Hilltop palace-fort in red sandstone and marble. The Sheesh Mahal is lined with tiny mirrors." },
  { id: "panna-meena", name: "Panna Meena ka Kund", category: "sight", area: "Amer", lat: 26.9862, lng: 75.8535, hours: daily(w("07:00", "18:00")), visitMin: 30, feePaise: 0, blurb: "A 16th-century stepwell with criss-crossing stairs on all four sides. Best in soft morning light." },
  { id: "anokhi-museum", name: "Anokhi Museum of Hand Printing", category: "sight", area: "Amer", lat: 26.9869, lng: 75.854, hours: except([1], w("10:30", "16:30")), visitMin: 60, feePaise: 80_00, blurb: "A restored haveli with live block-printing demonstrations. Closed on Mondays." },
  { id: "jaigarh-fort", name: "Jaigarh Fort", category: "sight", area: "Amer", lat: 26.9851, lng: 75.8456, hours: daily(w("09:00", "16:30")), visitMin: 90, feePaise: 150_00, blurb: "Guards Amber from the ridge above. Home to Jaivana, one of the largest cannons on wheels." },
  { id: "nahargarh-fort", name: "Nahargarh Fort", category: "sight", area: "Aravalli ridge", lat: 26.9373, lng: 75.8155, hours: daily(w("10:00", "17:30")), visitMin: 90, feePaise: 200_00, blurb: "Views over the whole Pink City. Stay into the evening for the sunset." },
  { id: "jal-mahal", name: "Jal Mahal", category: "nature", area: "Man Sagar Lake", lat: 26.9535, lng: 75.8463, hours: ALWAYS, visitMin: 20, feePaise: 0, blurb: "A palace sitting in the middle of Man Sagar Lake, seen from the promenade." },
  { id: "gaitore", name: "Gaitore ki Chhatriyan", category: "sight", area: "Nahargarh Road", lat: 26.9515, lng: 75.8325, hours: daily(w("09:00", "17:00")), visitMin: 40, feePaise: 30_00, blurb: "Carved marble cenotaphs of Jaipur's rulers, usually quiet." },
  { id: "hawa-mahal", name: "Hawa Mahal", category: "sight", area: "Old City", lat: 26.9239, lng: 75.8267, hours: daily(w("09:00", "16:30")), visitMin: 45, feePaise: 50_00, blurb: "The honeycomb facade of 953 small windows. Climb up for the view over Siredeori Bazaar." },
  { id: "city-palace", name: "City Palace", category: "sight", area: "Old City", lat: 26.9258, lng: 75.8237, hours: daily(w("09:30", "17:00")), visitMin: 120, feePaise: 300_00, blurb: "Still home to the royal family. Don't miss the four seasonal gates of Pritam Niwas Chowk." },
  { id: "jantar-mantar", name: "Jantar Mantar", category: "sight", area: "Old City", lat: 26.9248, lng: 75.8246, hours: daily(w("09:00", "16:30")), visitMin: 60, feePaise: 50_00, blurb: "Stone astronomical instruments from the 1730s, including a sundial accurate to two seconds." },
  { id: "albert-hall", name: "Albert Hall Museum", category: "sight", area: "Ram Niwas Garden", lat: 26.9116, lng: 75.8195, hours: daily(w("09:00", "17:00"), w("19:00", "22:00")), visitMin: 75, feePaise: 40_00, blurb: "Indo-Saracenic museum with an Egyptian mummy. Lit up and reopened in the evening." },
  { id: "birla-mandir", name: "Birla Mandir", category: "sight", area: "Tilak Nagar", lat: 26.8921, lng: 75.8156, hours: daily(w("06:00", "12:00"), w("15:00", "21:00")), visitMin: 40, feePaise: 0, blurb: "White-marble temple. Closes in the afternoon; best at dusk." },
  { id: "galtaji", name: "Galtaji (Monkey Temple)", category: "nature", area: "Galta", lat: 26.9178, lng: 75.8573, hours: daily(w("05:00", "21:00")), visitMin: 75, feePaise: 0, blurb: "Temples and natural springs in a gorge east of the city, with plenty of monkeys." },
  { id: "patrika-gate", name: "Patrika Gate", category: "sight", area: "Jawahar Circle", lat: 26.8418, lng: 75.8027, hours: daily(w("07:00", "21:00")), visitMin: 30, feePaise: 0, blurb: "A painted gateway, every surface covered in colour. Busy with photographers after 9." },
  { id: "sisodia-garden", name: "Sisodia Rani Garden", category: "nature", area: "Agra Road", lat: 26.8975, lng: 75.874, hours: daily(w("08:00", "18:00")), visitMin: 45, feePaise: 50_00, blurb: "Terraced Mughal-style garden with fountains and murals of Krishna." },
  { id: "johari-bazaar", name: "Johari Bazaar", category: "shopping", area: "Old City", lat: 26.9203, lng: 75.827, hours: daily(w("10:30", "20:30")), visitMin: 75, feePaise: 0, blurb: "Jewellers' street: silver, kundan and gemstones, plus block-printed fabric." },
  { id: "bapu-bazaar", name: "Bapu Bazaar", category: "shopping", area: "Old City", lat: 26.9177, lng: 75.8236, hours: except([0], w("10:30", "21:00")), visitMin: 60, feePaise: 0, blurb: "Mojari shoes, quilts and textiles. Closed on Sundays." },
  { id: "lmb", name: "Laxmi Mishthan Bhandar", category: "food", area: "Johari Bazaar", lat: 26.9228, lng: 75.8262, hours: daily(w("08:00", "23:00")), visitMin: 60, feePaise: 450_00, blurb: "Old-city institution since 1727. Try the ghewar and dal baati churma." },
  { id: "rawat", name: "Rawat Mishthan Bhandar", category: "food", area: "Station Road", lat: 26.9208, lng: 75.7884, hours: daily(w("06:00", "22:00")), visitMin: 30, feePaise: 150_00, blurb: "Famous for pyaaz kachori. Go before 11 for the freshest batch." },
  { id: "tapri", name: "Tapri Central", category: "food", area: "C-Scheme", lat: 26.9063, lng: 75.8053, hours: daily(w("08:00", "23:00")), visitMin: 45, feePaise: 300_00, blurb: "Chai and snacks on a rooftop overlooking Central Park." },
  { id: "chokhi-dhani", name: "Chokhi Dhani", category: "experience", area: "Tonk Road", lat: 26.7712, lng: 75.836, hours: daily(w("17:00", "23:00")), visitMin: 180, feePaise: 1_100_00, blurb: "An evening village fair: folk dance, puppets and an unlimited Rajasthani thali. Ticket includes dinner." },
  { id: "raj-mandir", name: "Raj Mandir Cinema", category: "experience", area: "Bhagwan Das Road", lat: 26.9161, lng: 75.8076, hours: daily(w("12:00", "23:59")), visitMin: 180, feePaise: 300_00, blurb: "A meringue-pink 1970s picture palace. Watching a Hindi film here is the point." },
];

export const PLACE_BY_ID = new Map([HOTEL, ...PLACES].map((p) => [p.id, p]));

export const CATEGORY_LABEL: Record<Category, string> = {
  sight: "Sights",
  food: "Food",
  shopping: "Shopping",
  nature: "Outdoors",
  experience: "Experiences",
};
