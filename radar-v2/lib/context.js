// 🌦️ The world's context beside V2's calls (the owner, 29.11, mechanism 2): the coming week's weather
// in each country's main commercial city (MET Norway's Locationforecast 2.0, CC BY 4.0, a User-Agent
// that names the site, robots.txt first) and the public holidays of the next 45 days (Nager.Date's open
// API; Israel from Hebcal's open API). Recorded every morning in V2's encrypted state as background
// only: nothing here changes a pick until a candidate that uses it passes the out-of-sample proof gate
// (skill-model-evolver). Paydays have no reliable open source and are not guessed. Pure.

/** The main commercial city of every country the world gap reads (lat, lon to two decimals). */
export const CITIES = Object.freeze({
  us: [40.71, -74.01], ca: [43.65, -79.38], gb: [51.51, -0.13], de: [52.52, 13.4], fr: [48.86, 2.35], es: [40.42, -3.7],
  it: [45.46, 9.19], jp: [35.68, 139.69], kr: [37.57, 126.98], in: [28.61, 77.21], au: [-33.87, 151.21], br: [-23.55, -46.63],
  mx: [19.43, -99.13], nl: [52.37, 4.9], be: [50.85, 4.35], ch: [47.38, 8.54], at: [48.21, 16.37], se: [59.33, 18.07],
  no: [59.91, 10.75], dk: [55.68, 12.57], fi: [60.17, 24.94], ie: [53.35, -6.26], pt: [38.72, -9.14], pl: [52.23, 21.01],
  cz: [50.08, 14.44], gr: [37.98, 23.73], ro: [44.43, 26.1], hu: [47.5, 19.04], ua: [50.45, 30.52], tr: [41.01, 28.98],
  ae: [25.2, 55.27], sa: [24.71, 46.68], eg: [30.04, 31.24], za: [-26.2, 28.05], ng: [6.52, 3.38], ke: [-1.29, 36.82],
  ma: [33.57, -7.59], sg: [1.35, 103.82], my: [3.14, 101.69], ph: [14.6, 120.98], id: [-6.21, 106.85], th: [13.76, 100.5],
  vn: [10.82, 106.63], tw: [25.03, 121.57], hk: [22.32, 114.17], pk: [24.86, 67.01], nz: [-36.85, 174.76], ar: [-34.6, -58.38],
  co: [4.71, -74.07], cl: [-33.45, -70.67], pe: [-12.05, -77.04], il: [32.09, 34.78],
});

export const MET = Object.freeze({ host: "https://api.met.no", path: "/weatherapi/locationforecast/2.0/compact" });
export const metUrl = ([lat, lon]) => `${MET.host}${MET.path}?lat=${lat.toFixed(2)}&lon=${lon.toFixed(2)}`;
export const nagerUrl = (year, cc) => `https://date.nager.at/api/v3/PublicHolidays/${year}/${cc.toUpperCase()}`;
export const hebcalUrl = (year) => `https://www.hebcal.com/hebcal?v=1&cfg=json&maj=on&min=off&mod=on&nx=off&ss=off&mf=off&c=off&i=on&year=${year}`;

const round1 = (x) => Math.round(x * 10) / 10;

/** The coming days' weather from a Locationforecast answer: per UTC day the mean temperature and the
 *  total precipitation (6-hour sums at 00/06/12/18, or hourly sums where only those exist). */
export function weekOf(answer, { days = 7 } = {}) {
  const series = Array.isArray(answer?.properties?.timeseries) ? answer.properties.timeseries : [];
  const byDay = new Map();
  for (const s of series) {
    const t = String(s?.time || "");
    const d = t.slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) continue;
    const day = byDay.get(d) || { temps: [], p6: 0, n6: 0, p1: 0 };
    const temp = s?.data?.instant?.details?.air_temperature;
    if (Number.isFinite(temp)) day.temps.push(temp);
    const hour = Number(t.slice(11, 13));
    const six = s?.data?.next_6_hours?.details?.precipitation_amount;
    if (Number.isFinite(six) && hour % 6 === 0) { day.p6 += six; day.n6 += 1; }
    const one = s?.data?.next_1_hours?.details?.precipitation_amount;
    if (Number.isFinite(one)) day.p1 += one;
    byDay.set(d, day);
  }
  const out = [...byDay.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).slice(0, days)
    .filter(([, x]) => x.temps.length)
    .map(([d, x]) => ({ d, t: round1(x.temps.reduce((s, v) => s + v, 0) / x.temps.length), p: round1(x.n6 ? x.p6 : x.p1) }));
  if (!out.length) return null;
  return { days: out, t: round1(out.reduce((s, x) => s + x.t, 0) / out.length), p: round1(out.reduce((s, x) => s + x.p, 0)) };
}

/** Public holidays within [from, from + window days): from Nager.Date's answer. */
export function holidaysOf(answer, from, { window = 45 } = {}) {
  const end = new Date(Date.parse(`${from}T00:00:00Z`) + window * 86_400_000).toISOString().slice(0, 10);
  return (Array.isArray(answer) ? answer : [])
    .filter((h) => /^\d{4}-\d{2}-\d{2}$/.test(String(h?.date || "")) && h.date >= from && h.date < end && (h.global !== false))
    .map((h) => ({ d: h.date, name: String(h.name || h.localName || "").slice(0, 60) }))
    .filter((h, i, a) => a.findIndex((x) => x.d === h.d) === i);
}

/** Israel's holidays and observances within the window: from Hebcal's answer (major and modern). */
export function hebcalOf(answer, from, { window = 45 } = {}) {
  const end = new Date(Date.parse(`${from}T00:00:00Z`) + window * 86_400_000).toISOString().slice(0, 10);
  return (Array.isArray(answer?.items) ? answer.items : [])
    .filter((x) => x && x.category === "holiday" && /^\d{4}-\d{2}-\d{2}/.test(String(x.date || "")))
    .map((x) => ({ d: String(x.date).slice(0, 10), name: String(x.title || "").slice(0, 60) }))
    .filter((h) => h.d >= from && h.d < end)
    .filter((h, i, a) => a.findIndex((x) => x.d === h.d && x.name === h.name) === i);
}

/** One morning's context record, with its counts. Kept 120 days in the state. */
export function contextDay(d, weather = {}, holidays = {}) {
  const w = Object.fromEntries(Object.entries(weather).filter(([, v]) => v));
  const h = Object.fromEntries(Object.entries(holidays).filter(([, v]) => Array.isArray(v)));
  return { d, weather: w, holidays: h, counts: { weather: Object.keys(w).length, holidays: Object.keys(h).length, of: Object.keys(CITIES).length } };
}
export function keepContext(doc = {}, day, { keepDays = 120 } = {}) {
  const days = [...(Array.isArray(doc.days) ? doc.days : []).filter((x) => x?.d !== day.d), day].sort((a, b) => (a.d < b.d ? -1 : 1));
  return { days: days.slice(-keepDays) };
}
