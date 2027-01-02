// 🟢 The morning's open list (the owner, 16.12: "what does a seller get in 5 seconds that makes them say wow?").
//
// Every morning, from the radar's own new-listings pool and its daily order readings: the listings rising
// fastest right now (the simple ranking's order, the one rule every sealed duel says holds), each read on the
// market the radar's own way (its most specific name: under 2,000 similar listings and no buzz in Google's US
// suggestions), and only the ones still open kept — at most 3 per niche, 12 in all. The page says how many were
// read and how many were already full, so a quiet morning reads as the work it is, never as an empty screen.
//
// What it says is what was measured that morning, never a forecast: a pace, the listings, a price, and a gross
// margin at a stated markup before ads and shipping. A week later every list is read again by the same counts
// ("what happened to last week's list"), losses included. The practice read of 5.12 (the hunter's `gated` side,
// 8 of 12 grew at 3 days, all of them open) is why this order is used; it is not a proof and is never said as one.
//
// Pure: no network, no file, no clock. Frozen helpers are imported read only.
import { itemMomentum, HOT } from "../../src/lib/growth/radarOpportunity.js";
import { freshPhrase, isSeasonal } from "../../src/lib/growth/freshRisers.js";
import { identityRefusalStrict } from "../../src/lib/growth/storeGate.js";
import { isNonProductListing } from "../../src/lib/growth/openListEligibility.js";

export const OPEN_LIST = Object.freeze({
  v: 1,
  minOrders: 100,               // 16.12, the first look by eye: 31–37 orders read +170% a week and were noise
  maxOrders: 5000,              // 5,000+ orders in 30 days is saturated with no question asked (saturation.js)
  minWeekPct: HOT.risingWeek,   // +10% a week: the radar's own "rising"
  read: 60,                     // names read on the market a morning, at most
  perNiche: 3,
  total: 12,
  markup: 2.5,                  // the stated markup for the gross margin line (a common one; the seller changes it)
  outcomeDays: 7,
  grewPct: 25,                  // the duel's own 7-day line
  keepDays: 35,
});

/** The niches a seller thinks in; every category key the radar reads lands in one. */
export const NICHES = Object.freeze({
  home: { he: "בית, מטבח וחיות מחמד", keys: ["home", "kitchen", "pets", "car"] },
  gadgets: { he: "גאדג'טים וכושר", keys: ["tech", "smartwatch", "earbuds", "fitness"] },
  kids: { he: "ילדים ותינוקות", keys: ["kids", "squishy"] },
  style: { he: "טיפוח, אופנה ותכשיטים", keys: ["beauty", "hair", "rings", "earrings", "necklaces", "bracelets", "watches", "bags", "clothing", "men", "mensocks", "mentanks"] },
});
// A category the radar reads outside these keys (its world categories) is placed by the listing's own words.
const WORDS = Object.freeze({
  home: /\b(kitchen|cook|bath|home|house|storage|organizer|cleaning|pet|dog|cat|car|garden|lamp|light|towel|cup|bottle)\b/i,
  gadgets: /\b(phone|usb|charger|keyboard|mouse|bluetooth|earphone|headphone|speaker|camera|smart|led|gadget|fitness|yoga|gym|sport)\b/i,
  kids: /\b(kid|kids|baby|child|children|toddler|toy|toys|infant)\b/i,
  style: /\b(women|woman|men|dress|sweater|cardigan|shirt|skirt|pants|jacket|coat|shoe|shoes|boots|bag|earring|earrings|necklace|bracelet|ring|jewelry|hair|makeup|beauty|nail|skin|watch)\b/i,
});
export const nicheOf = (category = "", title = "") => Object.entries(NICHES).find(([, n]) => n.keys.includes(String(category)))?.[0]
  || Object.entries(WORDS).find(([, re]) => re.test(String(title)))?.[0] || "more";

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const dayNum = (d) => Math.floor(Date.parse(`${d}T00:00:00Z`) / 86_400_000);
const addDays = (d, n) => new Date((dayNum(d) + n) * 86_400_000).toISOString().slice(0, 10);
const r1 = (x) => Math.round(x * 10) / 10;

// Read by eye on the first two mornings (16.12) and kept out by name: a "[brand]" placeholder, storage drives
// (a capacity the store cannot check), glue (a tool, the store's gate's own rule), licensed characters the
// identity check missed, and idol groups. Maker labels the strict check let through on 16.12 (Mallard, Lihong,
// Maruko) are kept out by name: a capitalised word cannot be told from Title Case in the store's English titles.
export const EXCLUDE = /\b(mallard|lihong|maruko)\b|\[(מותג|brand)\]|\bssd\b|hard drive|flash drive|כונן|\bglue\b|דבק|zootopia|judy\b.*\bnick|ג'ודי|kpop|k-pop|idol group|קבוצת בנות/i;

/** The morning's candidates in the simple ranking's order: read today, rising, small enough, a clean name. */
export function candidates(pool = {}, items = {}, today, { rules = OPEN_LIST } = {}) {
  const out = [];
  for (const e of Object.values(pool || {})) {
    if (!e || !/^\d{6,20}$/.test(String(e.id || ""))) continue;
    const series = items[e.id];
    if (!Array.isArray(series) || series.at(-1)?.[0] !== today) continue;
    const m = itemMomentum(series);
    if (!Number.isFinite(m.weekPct) || m.weekPct < rules.minWeekPct) continue;
    if (!(m.orders >= rules.minOrders && m.orders < rules.maxOrders)) continue;
    // The strict identity check: no brand, maker's brand, seller label or model code (the store's gate, read only).
    if (isNonProductListing(e) || isSeasonal(e.title) || identityRefusalStrict(e.title) || EXCLUDE.test(e.title)) continue;
    const phrase = freshPhrase(e.title);
    if (!phrase) continue;
    out.push({ id: e.id, title: e.title, image: e.image, link: e.link, price: e.price, niche: nicheOf(e.category, e.title), orders: m.orders, weekPct: m.weekPct, phrase });
  }
  return out.sort((a, b) => b.weekPct - a.weekPct || b.orders - a.orders || (a.id < b.id ? -1 : 1));
}

/** The list from the candidates and their market readings: open ones only, per niche, with the morning's tally. */
export function chooseOpen(cands = [], readings = {}, { rules = OPEN_LIST } = {}) {
  const tally = { read: 0, open: 0, saturated: 0, buzz: 0, unread: 0 };
  const per = {};
  const open = [];
  const phrases = new Set(); // one listing per name: two sellers of the same fishing line are one product (16.12)
  for (const c of cands) {
    if (isNonProductListing(c)) continue;
    const r = readings[c.id];
    if (!r) continue;
    tally.read++;
    const reason = r.reason;
    if (reason === "SATURATED") { tally.saturated++; continue; }
    if (reason === "BUZZ") { tally.buzz++; continue; }
    if (!r.unknown) { tally.unread++; continue; }
    tally.open++;
    if ((per[c.niche] || 0) >= rules.perNiche || open.length >= rules.total || (c.phrase && phrases.has(c.phrase))) continue;
    if (c.phrase) phrases.add(c.phrase);
    per[c.niche] = (per[c.niche] || 0) + 1;
    open.push({ ...c, listings: Number.isFinite(r.similar) ? r.similar : null, ...marginOf(c.price, rules) });
  }
  return { tally, open };
}

/** The gross margin at the stated markup, before ads and shipping: cost, a sale price, what is left. */
export function marginOf(price, { markup = OPEN_LIST.markup } = {}) {
  if (!Number.isFinite(price) || price <= 0) return { cost: null, sale: null, margin: null };
  const sale = Math.ceil(price * markup) - 0.1;
  return { cost: r1(price), sale: r1(sale), margin: r1(sale - price), markup };
}

/** A week later: each listed item's orders read again by the same counts. Unread stays unread, never zero. */
export function outcomesOf(history = [], items = {}, today, { rules = OPEN_LIST } = {}) {
  const out = [];
  for (const day of history) {
    if (!DAY.test(String(day?.d || ""))) continue;
    const due = addDays(day.d, rules.outcomeDays);
    if (due > today) continue;
    const rows = [];
    for (const it of day.items || []) {
      const s = Array.isArray(items[it.id]) ? items[it.id] : [];
      const y = s.find((r) => r[0] >= due && r[0] <= addDays(due, 3));
      if (!y || !Number.isFinite(it.orders) || it.orders <= 0) { rows.push({ id: it.id, title: it.title, unread: true }); continue; }
      const pct = r1((y[1] / it.orders - 1) * 100);
      rows.push({ id: it.id, title: it.title, from: it.orders, to: y[1], pct, grew: pct >= rules.grewPct && y[1] >= it.orders + 1 });
    }
    const read = rows.filter((x) => !x.unread);
    out.push({ d: day.d, due, read: read.length, grew: read.filter((x) => x.grew).length, rows });
  }
  return out.sort((a, b) => (a.d < b.d ? 1 : -1));
}

/** The history after this morning: today's list replaces an earlier one of the same day; old days leave. */
export function withToday(history = [], today, open = [], { rules = OPEN_LIST } = {}) {
  const keep = (Array.isArray(history) ? history : []).filter((h) => DAY.test(String(h?.d || "")) && h.d !== today && dayNum(today) - dayNum(h.d) <= rules.keepDays);
  return [{ d: today, items: open.map((o) => ({ id: o.id, title: o.titleHe || o.title, orders: o.orders })) }, ...keep];
}
