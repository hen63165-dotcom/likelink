// The store's evergreen ranking (the owner, 30.11: "a feed that adapts by itself to live demand, every season and
// every year; new spikes rise, what lingers rotates down, variety across kinds; amateur or watermarked pictures
// never lead"). Pure and display-only: it orders the products the shelf already lists. It never changes what the
// daily import brings (that pipeline already admits only items with ≥ 95% buyer satisfaction and ≥ 300 recent
// orders, src/lib/growth/deals.js), and it never shows a rating or an order count (the owner's rule, 26.10).
//
// Signals, each measured: how new the product is on the shelf (the daily import adds items that are rising at the
// store now), whether the store re-read its price in the last days, real views and exits to the store on LikeLink in
// the last weeks (publicDiscovery.js attention), the store's own sale, and the calendar (season and the year's
// shopping waves, computed from the date — no year is written anywhere).
import { circleOf } from "../homeShowcase.js";
import { dealBadge, groupOf, imageCandidates } from "./editorial.js";
import { cleanImage } from "../looks.js";

const DAY = 86_400_000;

/** The day in Israel as { y, m, d } (month 1–12). */
function israelDay(now) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date(now));
  const get = (t) => Number(parts.find((p) => p.type === t)?.value);
  return { y: get("year"), m: get("month"), d: get("day") };
}

// The four seasons in Israel, and what people shop in each (words of the product's own Hebrew title or kind).
export const SEASONS = Object.freeze({
  winter: { he: "חורף", months: [12, 1, 2], words: ["סוודר", "מעיל", "מגפ", "צעיף", "כובע גרב", "קרדיגן", "פליז", "חימום", "חורף", "כפפ", "שמיכ", "טרנינג", "גרבי"] },
  spring: { he: "אביב", months: [3, 4, 5], words: ["שמל", "סניקרס", "תיק", "משקפי שמש", "חולצ", "פרח", "אביב", "צמיד", "עגיל"] },
  summer: { he: "קיץ", months: [6, 7, 8], words: ["בגד ים", "סנדל", "משקפי שמש", "מאוורר", "כובע", "קיץ", "בקבוק", "מכנסיים קצרים", "חוף"] },
  autumn: { he: "סתיו", months: [9, 10, 11], words: ["ז'קט", "קרדיגן", "מגפ", "סוודר", "צעיף", "טרנינג", "סתיו", "גרבי", "סריג"] },
});

/** The season of a day in Israel. */
export function seasonOf(now = Date.now()) {
  const { m } = israelDay(now);
  const id = Object.keys(SEASONS).find((k) => SEASONS[k].months.includes(m));
  return { id, ...SEASONS[id] };
}

// Black Friday: the day after the fourth Thursday of November, in that day's own year.
function blackFriday(y) {
  const first = new Date(Date.UTC(y, 10, 1)).getUTCDay(); // 0 = Sunday
  const thursday = 1 + ((4 - first + 7) % 7) + 21;
  return Date.UTC(y, 10, thursday + 1);
}
// The first day of Hanukkah (25 Kislev), found in the Hebrew calendar the browser and Node already carry.
export function hanukkahStart(y) {
  const fmt = new Intl.DateTimeFormat("en-u-ca-hebrew", { timeZone: "UTC", month: "long", day: "numeric" });
  for (let t = Date.UTC(y, 10, 20); t <= Date.UTC(y, 11, 31); t += DAY) {
    const parts = fmt.formatToParts(new Date(t));
    if (parts.find((p) => p.type === "month")?.value === "Kislev" && parts.find((p) => p.type === "day")?.value === "25") return t;
  }
  return null;
}

/** The year's shopping waves active on a day (computed for that year), each with the words it lifts. */
export function wavesOn(now = Date.now()) {
  const { y, m, d } = israelDay(now);
  const today = Date.UTC(y, m - 1, d);
  const within = (from, to) => today >= from && today <= to;
  const out = [];
  if (within(Date.UTC(y, 0, 25), Date.UTC(y, 1, 14))) out.push({ id: "valentines", he: "מתנות לאהבה", words: ["לב", "זוג", "מתנה", "תכשיט", "טבעת", "שרשרת", "עגיל", "צמיד"], deals: false });
  if (within(Date.UTC(y, 7, 10), Date.UTC(y, 8, 10))) out.push({ id: "back-to-school", he: "חזרה ללימודים", words: ["תיק גב", "קלמר", "בקבוק", "קופסת אוכל", "מחברת", "אוזניות"], deals: false });
  if (within(Date.UTC(y, 9, 20), Date.UTC(y, 10, 11))) out.push({ id: "11-11", he: "11.11", words: [], deals: true });
  const bf = blackFriday(y);
  if (within(Date.UTC(y, 10, 12), bf + 3 * DAY)) out.push({ id: "black-friday", he: "בלאק פריידיי", words: [], deals: true });
  for (const start of [hanukkahStart(y), hanukkahStart(y - 1)].filter(Boolean)) {
    if (within(start - 30 * DAY, start + 8 * DAY)) out.push({ id: "hanukkah", he: "מתנות לחנוכה", words: ["מתנה", "צעצוע", "ילדים", "תכשיט", "משחק", "נר"], deals: false });
  }
  if (within(Date.UTC(y, 5, 15), Date.UTC(y, 6, 15))) out.push({ id: "summer-sale", he: "מבצעי קיץ", words: [], deals: true });
  return out;
}

// Pictures a person rejected by eye for every showcase (the owner, 30.11): a watermark on the seller's photo, a dim
// hand shot with burned-in text, a glove on green cloth. The product stays reachable by its own page and by search.
export const SHOWCASE_REJECT = Object.freeze({
  "ae-1005007822533405": "the seller's photo carries a watermark (a heart pendant in a gift box)",
  "ae-1005007011405828": "a dim hand shot with burned-in text",
  "p-live-03": "a glove on green cloth",
});
export const showcaseReady = (p) => !SHOWCASE_REJECT[String(p?.id || "")];

const has = (text, words) => words.some((w) => text.includes(w));

/**
 * One product's score and the reasons behind it (every part measured or computed, none guessed):
 * freshness on the shelf (half-life 10 days), the store re-read its price lately, real attention on LikeLink
 * (exits weigh three views), the store's own sale (more in a sale wave), the season and the year's waves, a picture
 * a person checked, the quality order of the catalog's own rules, and a rotation penalty for what lingers unseen.
 */
export function trendScore(p, { now = Date.now(), qualityIndex = null, total = 1 } = {}) {
  const born = Number(p?.createdAt) || 0;
  const ageDays = born ? Math.max(0, (now - born) / DAY) : 90;
  const fresh = Math.pow(0.5, ageDays / 10);
  const checked = Date.parse(p?.priceCheckedAt || "") || 0;
  const alive = checked && now - checked <= 3 * DAY ? 0.15 : 0;
  const att = p?.attention || { clicks: 0, views: 0 };
  const demand = Math.min(1, Math.log1p((Number(att.views) || 0) + 3 * (Number(att.clicks) || 0)) / Math.log1p(60));
  const waves = wavesOn(now);
  const sale = dealBadge(p);
  const saleWave = waves.some((w) => w.deals);
  const deal = sale ? (Math.min(sale.pct, 60) / 60) * (saleWave ? 0.6 : 0.35) : 0;
  const text = ` ${String(p?.displayTitle || p?.title || "")} ${circleOf(p)?.he || ""} `;
  const season = seasonOf(now);
  const inSeason = has(text, season.words) ? 0.3 : 0;
  const inWave = waves.some((w) => w.words.length && has(text, w.words)) ? 0.3 : 0;
  const verified = cleanImage(p) ? 0.4 : 0;
  const quality = qualityIndex === null ? 0 : (1 - qualityIndex / Math.max(1, total)) * 0.3;
  const linger = ageDays > 45 && demand === 0 ? -0.3 : 0;
  const score = fresh * 1.2 + alive + demand * 0.9 + deal + inSeason + inWave + verified + quality + linger;
  return { score: Math.round(score * 1000) / 1000, parts: { fresh, alive, demand, deal, inSeason, inWave, verified, quality, linger } };
}

/**
 * The store's order: rejected pictures out, scored by trendScore, then spread so no two neighbours are the same
 * kind of thing and no kind takes more than two of the first six (variety, never a repetitive wall).
 */
export function rankTrending(products = [], { now = Date.now(), qualityOrder = null } = {}) {
  const list = (Array.isArray(products) ? products : []).filter(showcaseReady);
  const total = list.length;
  const scored = list
    .map((p) => ({ p, s: trendScore(p, { now, qualityIndex: qualityOrder?.get?.(p.id) ?? null, total }).score }))
    .sort((a, b) => b.s - a.s || String(a.p.id).localeCompare(String(b.p.id)));
  const kindOf = (p) => circleOf(p)?.en || groupOf(p) || "other";
  const out = [];
  const pool = scored.slice();
  while (pool.length) {
    const prev = out.length ? kindOf(out[out.length - 1]) : null;
    const top6 = out.slice(0, 6);
    let i = pool.findIndex(({ p }) => kindOf(p) !== prev && (out.length >= 6 || top6.filter((q) => kindOf(q) === kindOf(p)).length < 2));
    if (i < 0) i = pool.findIndex(({ p }) => kindOf(p) !== prev);
    if (i < 0) i = 0;
    out.push(pool.splice(i, 1)[0].p);
  }
  return out;
}

/** True when a product has a picture worth trying at all (the page still hides it if the picture fails to load). */
export const hasPicture = (p) => imageCandidates(p).length > 0;
