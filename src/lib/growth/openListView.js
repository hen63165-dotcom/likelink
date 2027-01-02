// 🟢 The morning's open list on the site (the morning job makes it; deploy-frontend copies it to
// /radar/open-list.json). Pure: the one way the file reaches React, and the words it is said with.
// What IS only: how many were read, how many were already full, the open ones; a margin is "before ads and
// shipping" at a stated markup, never a profit; a quiet morning says the work that was done and when the next is.
import { isNonProductListing } from "./openListEligibility.js";

export const OPEN_LIST_URL = "https://hen63165-dotcom.github.io/likelink/radar/open-list.json";

const ID = /^\d{6,20}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
// The store sends short /e/ links and, since 12.2026, long /s/ ones (16.12: every link of the first published list).
const BUY = /^https:\/\/s\.click\.aliexpress\.com\/[es]\/[A-Za-z0-9_-]{4,2000}$/;
const IMG = /^https:\/\/(?:[a-z0-9-]+\.)*(?:alicdn|aliexpress-media|aliexpress)\.com\//i;
const num = (x) => (typeof x === "number" || (typeof x === "string" && x.trim() !== "")) && Number.isFinite(Number(x)) ? Number(x) : null;
const text = (s, n) => String(s || "").replace(/[<>]/g, "").replace(/\s+/g, " ").trim().slice(0, n);

/** The file as the page may use it, or null. */
export function cleanOpenList(raw) {
  if (!raw || typeof raw !== "object" || !Array.isArray(raw.open) || typeof raw.d !== "string" || !DAY.test(raw.d) || !Number.isFinite(Date.parse(raw.d)) || new Date(raw.d).toISOString().slice(0, 10) !== raw.d) return null;
  const niches = {};
  for (const [k, v] of Object.entries(raw.niches || {})) if (/^[a-z]+$/.test(k)) niches[k] = text(v, 40);
  const entries = Array.isArray(raw.open) ? raw.open : [];
  const excludedNonProduct = (Number.isSafeInteger(raw.excludedNonProduct) && raw.excludedNonProduct >= 0 ? raw.excludedNonProduct : 0) + entries.filter(isNonProductListing).length;
  const open = entries.filter((o) => !isNonProductListing(o) && ID.test(String(o?.id || "")) && typeof o.link === "string" && BUY.test(o.link) && typeof o.image === "string" && IMG.test(o.image)).slice(0, 12).map((o) => ({
    id: String(o.id), title: text(o.titleHe || o.title, 120), titleEn: text(o.title, 120), image: String(o.image), link: String(o.link),
    niche: /^[a-z]+$/.test(String(o.niche || "")) ? o.niche : "more",
    weekPct: num(o.weekPct), orders: num(o.orders), listings: num(o.listings), cost: num(o.cost), sale: num(o.sale), margin: num(o.margin), markup: num(o.markup),
    rate: num(o.rate) !== null && num(o.rate) > 0 && num(o.rate) <= 100 ? num(o.rate) : null,
    shop: /^\d{3,20}$/.test(String(o.shop ?? "")) ? String(o.shop) : null,
  }));
  const outcomes = (Array.isArray(raw.outcomes) ? raw.outcomes : []).filter((x) => DAY.test(String(x?.d || ""))).slice(0, 7).map((x) => ({
    d: x.d, due: DAY.test(String(x.due || "")) ? x.due : null, read: num(x.read) || 0, grew: num(x.grew) || 0,
    rows: (Array.isArray(x.rows) ? x.rows : []).slice(0, 12).map((r) => ({ title: text(r?.title, 80), unread: !!r?.unread, from: num(r?.from), to: num(r?.to), pct: num(r?.pct), grew: !!r?.grew })),
  }));
  return { d: raw.d, rising: num(raw.rising) || 0, read: num(raw.read) || 0, saturated: num(raw.saturated) || 0, buzz: num(raw.buzz) || 0, unread: num(raw.unread) || 0, openCount: open.length, excludedNonProduct, niches, open, outcomes, grewPct: num(raw.rules?.grewPct) || 25, days: num(raw.rules?.outcomeDays) || 7 };
}

const dm = (d) => d.split("-").reverse().slice(0, 2).map(Number).join(".");

/** The headline: the morning's work in one sentence, then what is open. */
export function openHeadline(list, lang = "he") {
  if (!list) return null;
  const full = list.saturated + list.buzz;
  const n = list.open.length;
  const allFull = list.read > 0 && full === list.read && !list.unread && !list.excludedNonProduct;
  if (lang === "en") {
    const work = `This morning (${list.d}): ${list.read} ${list.read === 1 ? "listing" : "listings"} checked; ${full} had high seller saturation or buzz.` +
      (list.excludedNonProduct === 1 ? " One freight/payment listing excluded from recommendations."
        : list.excludedNonProduct ? ` ${list.excludedNonProduct} freight/payment listings excluded from recommendations.` : "");
    const now = n ? `${n} rising ${n === 1 ? "product" : "products"} with an open market:` : allFull
      ? "All the listings checked had high seller saturation or buzz. The next list is prepared tomorrow morning."
      : "No eligible recommendations after today's checks and filtering. The next list is prepared tomorrow morning.";
    return { work, now };
  }
  const work = list.excludedNonProduct
    ? `הבוקר (${dm(list.d)}) ${list.read === 1 ? "נבדקה רשומה אחת" : `נבדקו ${list.read} רשומות`}. ${full} סווגו כעמוסות במוכרים או באזז; ${list.excludedNonProduct === 1 ? "קישור שירות או תשלום אחד סונן מההמלצות" : `${list.excludedNonProduct} קישורי שירות או תשלום סוננו מההמלצות`}.`
    : `הבוקר (${dm(list.d)}) עברנו על ${list.read} מוצרים שעולים מהר עכשיו. ${full} מהם כבר עמוסים במוכרים או באזז, וחסכנו לך להיכנס אליהם.`;
  const now = n >= 2 ? `הנה ${n} שעולים והשוק שלהם עוד פתוח:` : n === 1 ? "הנה המוצר היחיד שעולה והשוק שלו עוד פתוח:" : allFull
    ? "הבוקר כל המוצרים שנבדקו כבר עמוסים. הרשימה הבאה נבנית מחר בבוקר."
    : "רשימת ההמלצות הבוקר ריקה לאחר הבדיקה והסינון. הרשימה הבאה נבנית מחר בבוקר.";
  return { work, now };
}

/** One card's facts, each said as what it is. */
export function cardFacts(o, lang = "he") {
  const rows = [];
  if (lang === "en") {
    if (Number.isFinite(o.weekPct)) rows.push(`Orders: ${o.weekPct > 0 ? "+" : ""}${Math.round(o.weekPct)}% weekly (${Number.isFinite(o.orders) ? Math.round(o.orders).toLocaleString("en-US") : "unknown"} in 30 days)`);
    if (Number.isFinite(o.listings)) rows.push(`Similar listings on AliExpress: ${o.listings.toLocaleString("en-US")}`);
    if ([o.cost, o.sale, o.margin, o.markup].every(Number.isFinite)) rows.push(`Cost ₪${o.cost} · suggested sale ₪${o.sale} (×${o.markup}) · margin before ads and shipping ₪${o.margin}`);
    return rows;
  }
  if (Number.isFinite(o.weekPct)) rows.push(`הזמנות: ${o.weekPct > 0 ? "+" : ""}${Math.round(o.weekPct)}% בשבוע (${Number.isFinite(o.orders) ? Math.round(o.orders).toLocaleString("en-US") : "מספר חסר"} ב־30 יום)`);
  if (Number.isFinite(o.listings)) rows.push(`מוכרים דומים בכל אליאקספרס: ${o.listings.toLocaleString("en-US")}`);
  if (Number.isFinite(o.cost) && Number.isFinite(o.sale) && Number.isFinite(o.margin) && Number.isFinite(o.markup)) rows.push(`עלות ₪${o.cost} · מכירה ב־₪${o.sale} (×${o.markup}) · מרווח לפני פרסום ומשלוח ₪${o.margin}`);
  return rows;
}

/** Last week's lists: how many grew past the line, every item listed, losses included. */
export function outcomeLine(x, grewPct = 25, lang = "he") {
  if (lang === "en") return x.read ? `List of ${x.d}: ${x.grew} of ${x.read} grew by at least ${grewPct}% by ${x.due || x.d}` : `List of ${x.d}: follow-up reading pending`;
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
