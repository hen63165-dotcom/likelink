// 🟢 The morning's open list on the site (the morning job makes it; deploy-frontend copies it to
// /radar/open-list.json). Pure: the one way the file reaches React, and the words it is said with.
// What IS only: how many were read, how many were already full, the open ones; a margin is "before ads and
// shipping" at a stated markup, never a profit; a quiet morning says the work that was done and when the next is.
export const OPEN_LIST_URL = "https://hen63165-dotcom.github.io/likelink/radar/open-list.json";

const ID = /^\d{6,20}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
// The store sends short /e/ links and, since 12.2026, long /s/ ones (16.12: every link of the first published list).
const BUY = /^https:\/\/s\.click\.aliexpress\.com\/[es]\/[A-Za-z0-9_-]{4,2000}$/;
const IMG = /^https:\/\/[a-z0-9.-]*(alicdn|aliexpress-media|aliexpress)\.com\//i;
const num = (x) => (Number.isFinite(Number(x)) ? Number(x) : null);
const text = (s, n) => String(s || "").replace(/[<>]/g, "").replace(/\s+/g, " ").trim().slice(0, n);

/** The file as the page may use it, or null. */
export function cleanOpenList(raw) {
  if (!raw || typeof raw !== "object" || !DAY.test(String(raw.d || ""))) return null;
  const niches = {};
  for (const [k, v] of Object.entries(raw.niches || {})) if (/^[a-z]+$/.test(k)) niches[k] = text(v, 40);
  const open = (Array.isArray(raw.open) ? raw.open : []).filter((o) => ID.test(String(o?.id || "")) && BUY.test(String(o?.link || "")) && IMG.test(String(o?.image || ""))).slice(0, 12).map((o) => ({
    id: String(o.id), title: text(o.titleHe || o.title, 120), image: String(o.image), link: String(o.link),
    niche: /^[a-z]+$/.test(String(o.niche || "")) ? o.niche : "more",
    weekPct: num(o.weekPct), orders: num(o.orders), listings: num(o.listings), cost: num(o.cost), sale: num(o.sale), margin: num(o.margin), markup: num(o.markup),
    rate: num(o.rate) !== null && num(o.rate) > 0 && num(o.rate) <= 100 ? num(o.rate) : null,
    shop: /^\d{3,20}$/.test(String(o.shop ?? "")) ? String(o.shop) : null,
  }));
  const outcomes = (Array.isArray(raw.outcomes) ? raw.outcomes : []).filter((x) => DAY.test(String(x?.d || ""))).slice(0, 7).map((x) => ({
    d: x.d, due: DAY.test(String(x.due || "")) ? x.due : null, read: num(x.read) || 0, grew: num(x.grew) || 0,
    rows: (Array.isArray(x.rows) ? x.rows : []).slice(0, 12).map((r) => ({ title: text(r.title, 80), unread: !!r.unread, from: num(r.from), to: num(r.to), pct: num(r.pct), grew: !!r.grew })),
  }));
  return { d: raw.d, rising: num(raw.rising) || 0, read: num(raw.read) || 0, saturated: num(raw.saturated) || 0, buzz: num(raw.buzz) || 0, unread: num(raw.unread) || 0, openCount: num(raw.open?.length) ?? 0, niches, open, outcomes, grewPct: num(raw.rules?.grewPct) || 25, days: num(raw.rules?.outcomeDays) || 7 };
}

const dm = (d) => d.split("-").reverse().slice(0, 2).map(Number).join(".");

/** The headline: the morning's work in one sentence, then what is open. */
export function openHeadline(list) {
  if (!list) return null;
  const full = list.saturated + list.buzz;
  const work = `הבוקר (${dm(list.d)}) עברנו על ${list.read} מוצרים שעולים מהר עכשיו. ${full} מהם כבר עמוסים במוכרים או באזז, וחסכנו לך להיכנס אליהם.`;
  const n = list.open.length;
  const now = n >= 2 ? `הנה ${n} שעולים והשוק שלהם עוד פתוח:` : n === 1 ? "הנה המוצר היחיד שעולה והשוק שלו עוד פתוח:" : "הבוקר כל המוצרים שעולים כבר עמוסים. הרשימה הבאה נבנית מחר בבוקר.";
  return { work, now };
}

/** One card's facts, each said as what it is. */
export function cardFacts(o) {
  const rows = [];
  if (Number.isFinite(o.weekPct)) rows.push(`הזמנות: ${o.weekPct > 0 ? "+" : ""}${Math.round(o.weekPct)}% בשבוע (${Math.round(o.orders || 0).toLocaleString("en-US")} ב־30 יום)`);
  if (Number.isFinite(o.listings)) rows.push(`מוכרים דומים בכל אליאקספרס: ${o.listings.toLocaleString("en-US")}`);
  if (Number.isFinite(o.cost) && Number.isFinite(o.sale) && Number.isFinite(o.margin)) rows.push(`עלות ₪${o.cost} · מכירה ב־₪${o.sale} (×${o.markup}) · מרווח לפני פרסום ומשלוח ₪${o.margin}`);
  return rows;
}

/** Last week's lists: how many grew past the line, every item listed, losses included. */
export function outcomeLine(x, grewPct = 25) {
  return x.read ? `רשימת ${dm(x.d)}: ${x.grew} מתוך ${x.read} עלו ב־${grewPct}% ויותר עד ${dm(x.due || x.d)}` : `רשימת ${dm(x.d)}: הקריאה החוזרת בדרך`;
}

/** The gross margin at a markup the visitor moves (the store's price × markup, rounded to .90). */
export function quickMargin(price, markup = 2.5) {
  const p = Number(price);
  const m = Math.min(5, Math.max(1.2, Number(markup) || 2.5));
  if (!Number.isFinite(p) || p <= 0) return null;
  const sale = Math.ceil(p * m) - 0.1;
  return { cost: Math.round(p * 10) / 10, sale: Math.round(sale * 10) / 10, margin: Math.round((sale - p) * 10) / 10, markup: m };
}

/** "Full" on the hype meter's own reading: more listings than the radar's line, or buzz. */
export const isFull = (hype) => !!hype && ((Number.isFinite(hype.listings) && hype.listings > 2000) || hype.level === "EVERYWHERE" || hype.level === "BUZZING");
