// 👀 רשימת המעקב: "מבצע אמיתי או מזויף" (the owner, 8.12: "people must have a reason to sign up — rare in the field,
// with reliable results"). A signed-in person adds products from any check; every morning the radar reads each one's
// price at the store (the owner's affiliate account, ILS, shipped to Israel) and keeps it beside the radar's own sealed
// public record; the moment the price is really under the usual price the radar recorded (realDeal.js dealVerdict:
// REAL_LOW or LOWER, from 3 readings over 5 days) her phone gets one alert. A seller's "before" price never counts.
// Pure: no network, no storage.
import { dealVerdict } from "./realDeal.js";

export const WATCH = Object.freeze({
  maxItems: 30, // products a person may follow
  maxSubs: 5, // devices that get her alerts
  keepDays: 90, // daily prices kept per product
  alertStates: Object.freeze(["REAL_LOW", "LOWER"]),
  realertPct: 3, // a second alert only when the price fell at least this much further
});

const ITEM_ID = /^\d{6,20}$/;

/**
 * 🌍 Where the store's price is read (the owner, 8.12: "the radar worldwide, no door closed"): AliExpress's own
 * official affiliate API answers a product's price for the buyer's country in its currency, so a shopper anywhere
 * follows the price she really pays. Israel stays first and joins the radar's sealed public record; every other
 * country builds its own record from the day the product is followed.
 */
export const COUNTRIES = Object.freeze({
  IL: Object.freeze({ cur: "ILS", sym: "₪", he: "ישראל", en: "Israel" }),
  US: Object.freeze({ cur: "USD", sym: "$", he: "ארצות הברית", en: "United States" }),
  GB: Object.freeze({ cur: "GBP", sym: "£", he: "בריטניה", en: "United Kingdom" }),
  DE: Object.freeze({ cur: "EUR", sym: "€", he: "גרמניה", en: "Germany" }),
  FR: Object.freeze({ cur: "EUR", sym: "€", he: "צרפת", en: "France" }),
  ES: Object.freeze({ cur: "EUR", sym: "€", he: "ספרד", en: "Spain" }),
  IT: Object.freeze({ cur: "EUR", sym: "€", he: "איטליה", en: "Italy" }),
  NL: Object.freeze({ cur: "EUR", sym: "€", he: "הולנד", en: "Netherlands" }),
  PL: Object.freeze({ cur: "PLN", sym: "zł", he: "פולין", en: "Poland" }),
  CA: Object.freeze({ cur: "CAD", sym: "C$", he: "קנדה", en: "Canada" }),
  AU: Object.freeze({ cur: "AUD", sym: "A$", he: "אוסטרליה", en: "Australia" }),
  BR: Object.freeze({ cur: "BRL", sym: "R$", he: "ברזיל", en: "Brazil" }),
  MX: Object.freeze({ cur: "MXN", sym: "MX$", he: "מקסיקו", en: "Mexico" }),
  KR: Object.freeze({ cur: "KRW", sym: "₩", he: "קוריאה", en: "South Korea" }),
  JP: Object.freeze({ cur: "JPY", sym: "¥", he: "יפן", en: "Japan" }),
});
export const countryOf = (c) => (Object.hasOwn(COUNTRIES, String(c || "")) ? String(c) : "IL");
/** One followed product in one country: the item number alone for Israel (the radar's own record), else item|country. */
export const watchKey = (id, c) => (countryOf(c) === "IL" ? String(id || "") : `${String(id || "")}|${countryOf(c)}`);
export const symOf = (c) => COUNTRIES[countryOf(c)].sym;
const safeImage = (u) => (/^https:\/\/[^\s"'<>]+$/.test(String(u || "")) ? String(u) : null);

/** A person's list after adding one product (an AliExpress item number), newest first; refuses past the limit. */
export function addItem(list = [], { itemId, title = "", image = null, country = "IL" } = {}, now = Date.now(), { rules = WATCH } = {}) {
  const id = String(itemId || "");
  if (!ITEM_ID.test(id)) return { ok: false, error: "bad_item", list };
  const c = countryOf(country);
  const items = Array.isArray(list) ? list : [];
  if (items.some((x) => keyOfItem(x) === watchKey(id, c))) return { ok: true, list: items };
  if (items.length >= rules.maxItems) return { ok: false, error: "list_full", list: items };
  const item = { id, title: String(title || "").trim().slice(0, 140), image: safeImage(image), addedAt: new Date(now).toISOString() };
  if (c !== "IL") item.c = c;
  return { ok: true, list: [item, ...items] };
}

/** A followed product's key (its item number, and its country when that is not Israel). */
export const keyOfItem = (x) => watchKey(x?.id, x?.c);

/** The list without one followed product, named by its key (item number, or item|country). */
export const removeItem = (list = [], key) => (Array.isArray(list) ? list : []).filter((x) => keyOfItem(x) !== String(key || ""));

/** One morning's price joins a product's own series (one per day, the newest kept), at most keepDays. */
export function addReading(series = [], d, price, { rules = WATCH } = {}) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(d)) || !(Number(price) > 0)) return series;
  const next = (Array.isArray(series) ? series : []).filter((r) => r[0] !== d);
  next.push([d, Math.round(Number(price) * 100) / 100]);
  return next.sort((a, b) => (a[0] < b[0] ? -1 : 1)).slice(-rules.keepDays);
}

/** The radar's public series and the watch's own, one reading a day (the public record wins on a shared day). */
export function mergeSeries(publicSeries = [], ownSeries = []) {
  const byDay = new Map();
  for (const r of Array.isArray(ownSeries) ? ownSeries : []) if (Array.isArray(r) && r[1] > 0) byDay.set(r[0], r[1]);
  for (const r of Array.isArray(publicSeries) ? publicSeries : []) if (Array.isArray(r) && r[1] > 0) byDay.set(r[0], r[1]);
  return [...byDay.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1));
}

/**
 * Whether today's reading is an alert: a real deal by the radar's record, and either the first alert for this
 * product or a price at least realertPct under the last one alerted. → { send, verdict }.
 */
export function alertFor(series = [], today, last = null, { rules = WATCH } = {}) {
  const verdict = dealVerdict(series, { today });
  if (!rules.alertStates.includes(verdict.state)) return { send: false, verdict };
  if (last && Number(last.price) > 0 && verdict.now > last.price * (1 - rules.realertPct / 100)) return { send: false, verdict };
  return { send: true, verdict };
}

const shekel = (n) => (Number.isInteger(n) ? String(n) : Number(n).toFixed(2));
const dm = (d) => (typeof d === "string" && d.length >= 10 ? `${Number(d.slice(8, 10))}.${Number(d.slice(5, 7))}` : "");

/** The alert's words: what the record shows, with its numbers and day. */
export function alertText(item = {}, verdict = {}) {
  const name = String(item.title || "המוצר שבמעקב").slice(0, 60);
  const pct = Math.abs(Number(verdict.vsUsual) || 0);
  const m = symOf(item.c);
  const body = verdict.state === "REAL_LOW"
    ? `${m}${shekel(verdict.now)}: המחיר הכי נמוך שהרדאר רשם מאז ${dm(verdict.since)}, ${pct}% מתחת למחיר הרגיל (${m}${shekel(verdict.usual)})`
    : `${m}${shekel(verdict.now)}: ${pct}% מתחת למחיר הרגיל שהרדאר רשם (${m}${shekel(verdict.usual)})`;
  const key = keyOfItem(item);
  return { title: `מבצע אמיתי: ${name}`, body, url: `/watch?i=${encodeURIComponent(key)}`, tag: `watch-${key}` };
}

/** A device for her alerts: an https push endpoint, at most maxSubs, the newest kept. */
export function addSub(subs = [], subscription, { rules = WATCH } = {}) {
  const endpoint = String(subscription?.endpoint || "");
  if (!/^https:\/\/[^\s]+$/.test(endpoint) || !subscription?.keys?.p256dh || !subscription?.keys?.auth) return { ok: false, subs };
  const clean = { endpoint, keys: { p256dh: String(subscription.keys.p256dh), auth: String(subscription.keys.auth) } };
  return { ok: true, subs: [...(Array.isArray(subs) ? subs : []).filter((s) => s.endpoint !== endpoint), clean].slice(-rules.maxSubs) };
}

/** The person's key in the store: 24 hex of SHA-256 of the auth user's id is made by the server; here, its shape. */
export const isUserKey = (k) => /^[0-9a-f]{24}$/.test(String(k || ""));

/**
 * The radar's calibrated chance for a followed product, only when the board carries one for that item and its
 * record proves it (radarBoard.js keeps `rec` only with ≥ 100 graded and skill above 0). → { h, line, p, rec } | null.
 * The board's new-product rows are read wherever they sit under `fresh` (a list of rows with `id` and `promise`).
 */
export function chanceOf(board, itemId) {
  const id = String(itemId || "");
  if (!id || !board?.fresh || typeof board.fresh !== "object") return null;
  for (const rows of Object.values(board.fresh)) {
    if (!Array.isArray(rows)) continue;
    const row = rows.find((r) => r && String(r.id) === id);
    const c = row?.promise?.chance;
    if (c && c.rec && Number.isInteger(c.p)) return { h: row.promise.h, line: c.line, p: c.p, rec: c.rec };
  }
  return null;
}

const addDays = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/**
 * What the record of one product holds today, said as it is: since when it is recorded, how many mornings, the
 * newest price, and, while too short for a verdict (realDeal.js PRICE: 3 earlier readings over 5 days), the
 * earliest morning a verdict can come if every morning is read. → { first, last, n, now, ready, readyBy }.
 */
export function recordState(series = [], today) {
  const s = (Array.isArray(series) ? series : []).filter((r) => Array.isArray(r) && r[1] > 0 && (!today || r[0] <= today));
  if (!s.length) return { first: null, last: null, n: 0, now: null, ready: false, readyBy: null };
  const first = s[0][0], last = s.at(-1)[0];
  const earlier = s.filter((r) => r[0] < (today || last));
  const spanOk = (Date.parse(today || last) - Date.parse(first)) / 86_400_000 >= 5;
  const ready = earlier.length >= 3 && spanOk;
  const byCount = addDays(today || last, Math.max(0, 3 - earlier.length));
  const bySpan = addDays(first, 5);
  return { first, last, n: s.length, now: s.at(-1)[1], ready, readyBy: ready ? null : (byCount > bySpan ? byCount : bySpan) };
}

/** Points for a small price line (oldest → newest), the last 30 readings. */
export function sparkPoints(series = [], { width = 160, height = 40 } = {}) {
  const s = (Array.isArray(series) ? series : []).filter((r) => r[1] > 0).slice(-30);
  if (s.length < 2) return "";
  const ps = s.map((r) => r[1]), lo = Math.min(...ps), hi = Math.max(...ps), span = hi - lo || 1;
  return s.map((r, i) => `${Math.round((i / (s.length - 1)) * width)},${Math.round(height - 2 - ((r[1] - lo) / span) * (height - 4))}`).join(" ");
}
