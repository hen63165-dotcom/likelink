// מד ההייפ (the owner, 2026-11-16: "everyone needs it on their phone right now"). For any product a
// shopper checks (the magic button, and the same answer on WhatsApp), how much the world is talking
// about it TODAY, from measurements taken at the moment of the check:
//   buzz     — Google's public suggestions in the US for the product's own two-word phrase (the
//              store's English title, freshPhrase): do people add "tiktok", "viral", "trending" or
//              "amazon" to it (worldPulse ECHO)?
//   listings — how many search results the store returns for that phrase. A count of results, not of
//              sellers (one seller can hold several) and not a market size;
//   orders   — the item's own 30-day orders, used only to tell EARLY from QUIET, never shown (the
//              magic button's rule: orders, ratings and commission never leave the server).
// A reading of today's signals, never a forecast or a promise: every level prints what was measured.
// What each signal IS (the owner's directive, 13.12): the words tiktok / viral / amazon beside the name in
// Google's US suggestions are a SEARCH_PROXY — people typing them into Google — and never a measurement
// taken inside TikTok or Amazon. No level or hint says a product "is viral" or "talked about on the
// networks"; each says where the sign was read. `evidence` carries the type of every signal.
// Pure; the magic server does the reading (api/_utils/magicHandler.mjs).

import { ECHO, PRODUCT_NOUNS } from "./worldPulse.js";
import { phrasesOf } from "./radarDiscovery.js";

/**
 * The phrase people would search for the item (pure): the first two-word phrase of its English
 * store title that ENDS in a thing people buy ("soap dispenser", not "automatic liquid"); else the
 * first phrase. 2026-11-16: the first live check read "automatic liquid" for a soap dispenser.
 */
export function hypePhrase(title = "") {
  const all = [...phrasesOf(String(title || ""))];
  return all.find((p) => PRODUCT_NOUNS.has(p.split(" ").at(-1))) || all[0] || null;
}

/**
 * The names to try for an item, most specific first (pure): the three-word phrases around the product phrase,
 * then the two-word phrase itself. 14.12, an outside audit: a Montessori toy shaped as a tissue box was measured
 * as "tissue box", so the count and the search signs belonged to plain tissue boxes — another product. Which
 * candidate really names the item is decided by the store's own categories (identityOf), never by the words alone.
 */
export function phraseCandidates(title = "", { max = 3 } = {}) {
  const pairs = [...phrasesOf(String(title || ""))];
  const base = hypePhrase(title);
  if (!base) return [];
  const k = pairs.indexOf(base);
  const [a, b] = base.split(" ");
  const out = [];
  const before = k > 0 && pairs[k - 1].split(" ")[1] === a ? `${pairs[k - 1].split(" ")[0]} ${base}` : null;
  const after = k >= 0 && pairs[k + 1] && pairs[k + 1].split(" ")[0] === b ? `${base} ${pairs[k + 1].split(" ")[1]}` : null;
  for (const p of [before, after, base]) if (p && !out.includes(p)) out.push(p);
  return out.slice(-Math.max(1, max));
}

/**
 * Whether the store's answer for a name is about the same kind of thing as the item (pure). The store puts every
 * listing in a category; when more than half of the first results sit in the item's own category the name is
 * CONFIRMED for it, otherwise it names another kind (OTHER_KIND). No category on either side: NOT_CHECKED, which
 * is never a confirmation. A majority is the whole rule; no number is tuned.
 */
export function identityOf(item = {}, results = []) {
  const level = item?.c2 ? "c2" : item?.c1 ? "c1" : null;
  const cats = (Array.isArray(results) ? results : []).map((r) => String(r?.[level] || "")).filter(Boolean);
  if (!level || !cats.length) return { state: "NOT_CHECKED", same: null, of: cats.length || null, by: null };
  const same = cats.filter((c) => c === String(item[level])).length;
  return { state: same * 2 > cats.length ? "CONFIRMED" : "OTHER_KIND", same, of: cats.length, by: level === "c2" ? "store_subcategory" : "store_category" };
}

export const HYPE = Object.freeze({
  manyListings: 2000, // as the radar's fresh check (freshRisers FRESH.maxSimilar): many sellers already
  buyers: 300, // 30-day orders from which an item has real buyers (the radar's pick bar)
});

export const HYPE_LEVELS = Object.freeze({
  EVERYWHERE: Object.freeze({ he: "🔥 הרבה תוצאות, וסימני באז בחיפוש", en: "🔥 Many results, buzz signs in search", hint: "הרבה תוצאות חיפוש לשם בחנות, ובחיפושי גוגל בארה״ב מצרפים לשם שלו טיקטוק, ויראלי או אמזון" }),
  BUZZING: Object.freeze({ he: "🚀 סימני באז בחיפוש", en: "🚀 Buzz signs in search", hint: "בחיפושי גוגל בארה״ב מצרפים לשם שלו טיקטוק, ויראלי או אמזון, ועדיין יחסית מעט תוצאות לשם בחנות" }),
  KNOWN: Object.freeze({ he: "🏪 הרבה תוצאות, חיפוש שקט", en: "🏪 Many results, quiet search", hint: "הרבה תוצאות חיפוש לשם בחנות, וחיפושי גוגל בארה״ב שקטים סביבו כרגע" }),
  EARLY: Object.freeze({ he: "🌱 יש הזמנות, מעט תוצאות", en: "🌱 Orders exist, few results", hint: "החנות מדווחת על הזמנות למוצר, מעט תוצאות חיפוש לשם, וחיפושי גוגל בארה״ב עוד שקטים סביבו" }),
  QUIET: Object.freeze({ he: "🤫 עוד שקט", en: "🤫 Still quiet", hint: "מעט תוצאות חיפוש לשם, וחיפושי גוגל בארה״ב שקטים סביבו" }),
  OTHER_KIND: Object.freeze({ he: "🔎 השם משותף לסוגי מוצר אחרים", en: "🔎 The name is shared with other kinds of product", hint: "רוב התוצאות לשם הקצר של המוצר שייכות לקטגוריה אחרת בחנות, ולכן הספירה וסימני החיפוש נשארים מחוץ לתשובה" }),
  MEASURING: Object.freeze({ he: "⏳ נמדד עכשיו", en: "⏳ Being measured", hint: "הבדיקה הבאה תשלים את המדידה" }),
});

const ECHO_HE = Object.freeze({ tiktok: "טיקטוק/ויראלי", amazon: "אמזון" });

/**
 * What kind of evidence each signal is. SEARCH_PROXY: words people type into a search box (an indirect
 * sign about another platform). MARKETPLACE_COUNT: a count the store itself returned. A signal read
 * inside a platform (DIRECT_PLATFORM_SIGNAL) is none of the hype meter's: it reads no such door.
 */
export const EVIDENCE_TYPES = Object.freeze({
  SEARCH_PROXY: Object.freeze({ he: "סימן עקיף מחיפוש", en: "Indirect sign from search" }),
  MARKETPLACE_COUNT: Object.freeze({ he: "ספירה מהחנות", en: "A count from the store" }),
  DIRECT_PLATFORM_SIGNAL: Object.freeze({ he: "מדידה ישירה בפלטפורמה", en: "Read inside the platform" }),
});
export const PROXY_NOTE = Object.freeze({
  he: "סימן עקיף: נקרא ממה שמקלידים בגוגל בארה״ב ליד השם, מחוץ לטיקטוק ולאמזון.",
  en: "An indirect sign, read from what people type into Google in the US beside the name, outside TikTok and Amazon.",
});

/**
 * A number as it was measured (pure): null, undefined, "" and anything that is no number stay NOT measured
 * (null); a real 0 stays 0. `Number(null)` and `Number("")` are 0, so a missing value must never reach
 * `Number()` bare: a missing order count would read as "nobody bought it".
 */
export function measuredNumber(v) {
  if (v === null || v === undefined) return null;
  if (typeof v === "string" && v.trim() === "") return null;
  if (typeof v === "boolean") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

/** How a value stands (pure): MEASURED_ZERO, MEASURED_VALUE or NOT_MEASURED. A failed source is the caller's to name. */
export const statusOf = (v) => (measuredNumber(v) === null ? "NOT_MEASURED" : measuredNumber(v) === 0 ? "MEASURED_ZERO" : "MEASURED_VALUE");

/** What each count is, and is not (shown behind "what was measured"). */
export const LIMITS = Object.freeze({
  listings: Object.freeze({ he: "מספר תוצאות חיפוש לשם בחנות. מוכר אחד יכול להופיע בכמה תוצאות, וזה שונה ממספר מוכרים או משווי שוק.", en: "The number of search results for the name in the store. One seller can appear in several results; it is neither a count of sellers nor a market size." }),
  buzz: Object.freeze({ he: PROXY_NOTE.he, en: PROXY_NOTE.en }),
  orders: Object.freeze({ he: "הזמנות ב־30 יום כפי שהחנות מדווחת על המודעה הזאת. זה שונה ממספר קונים, והמספר עצמו נשאר בשרת.", en: "Orders in 30 days as the store reports for this listing. It is no count of buyers, and the number itself stays on the server." }),
});

/**
 * Whether the item's own demand was measured (pure): BUYERS (the store's 30-day orders reach the radar's
 * pick bar), FEW (measured, 1 or more, under it), ZERO (measured, and the store reports none: never said as
 * "there are orders") or NOT_MEASURED (no item, or the store sent none).
 */
export function demandOf(orders, { rules = HYPE } = {}) {
  const n = measuredNumber(orders);
  return n === null ? "NOT_MEASURED" : n >= rules.buyers ? "BUYERS" : n > 0 ? "FEW" : "ZERO";
}

/** The evidence behind a reading (pure): every signal with its type, its source and whether it was read. */
export function evidenceOf({ buzz = null, listings = null, orders = undefined } = {}) {
  const ev = [
    { id: "buzz", type: "SEARCH_PROXY", kind: "OBSERVED_SIGNAL", source: "google_suggestions_us", country: "US", status: Array.isArray(buzz) ? (buzz.length ? "MEASURED_VALUE" : "MEASURED_ZERO") : "NOT_MEASURED", measured: Array.isArray(buzz), value: Array.isArray(buzz) ? [...buzz] : null },
    { id: "listings", type: "MARKETPLACE_COUNT", kind: "VERIFIED_FACT", source: "aliexpress_listings", marketplace: "aliexpress", unit: "search_results", status: statusOf(listings), measured: measuredNumber(listings) !== null, value: measuredNumber(listings) },
  ];
  // The order count itself never leaves the server (the magic button's rule): only whether it was measured.
  if (orders !== undefined) ev.push({ id: "orders", type: "MARKETPLACE_COUNT", kind: "VERIFIED_FACT", source: "aliexpress_item", marketplace: "aliexpress", unit: "orders_30d", window: "30d", status: statusOf(orders), measured: measuredNumber(orders) !== null, value: null });
  return ev;
}

/** The networks echoed in the US suggestions for the phrase (pure): ["tiktok", "amazon"]. */
export function buzzOf(suggestions) {
  if (!Array.isArray(suggestions)) return null;
  return ["tiktok", "amazon"].filter((k) => suggestions.some((s) => ECHO[k].test(String(s))));
}

/**
 * The level from today's measurements (pure; tested). `suggestions` null = Google did not answer,
 * `listings` null = the store did not answer: either one missing → MEASURING, never a guess.
 */
export function hypeOf({ phrase = null, suggestions = null, listings = null, orders = null, identity = null } = {}, { rules = HYPE } = {}) {
  const buzz = buzzOf(suggestions);
  const n = measuredNumber(listings);
  const demand = demandOf(orders, { rules });
  const method = { method: "hype-2", line: rules.manyListings };
  if (!phrase || buzz === null || n === null) return { level: "MEASURING", ...HYPE_LEVELS.MEASURING, phrase: phrase || null, buzz: buzz || [], listings: n, demand, lines: [], evidence: evidenceOf({ buzz, listings: n, orders }), ...method };
  if (identity?.state === "OTHER_KIND") {
    // The name measured is another kind of product: its count and search signs say nothing about this item.
    const lines = [`מתוך ${identity.of} התוצאות הראשונות לשם ״${phrase}״, ${identity.same} מאותה קטגוריה של המוצר בחנות.`];
    return { level: "OTHER_KIND", ...HYPE_LEVELS.OTHER_KIND, phrase, buzz: [], listings: null, demand, identity, lines, evidence: evidenceOf({ buzz: null, listings: null, orders }), ...method };
  }
  const many = n >= rules.manyListings;
  const level = buzz.length ? (many ? "EVERYWHERE" : "BUZZING") : many ? "KNOWN" : demand === "BUYERS" ? "EARLY" : "QUIET";
  const lines = [
    buzz.length
      ? `בגוגל בארה״ב משלימים את ״${phrase}״ עם ${buzz.map((k) => ECHO_HE[k]).join(" ו")}.`
      : `בגוגל בארה״ב ההשלמות של ״${phrase}״ שקטות (עוד שקט סביב טיקטוק, ויראלי ואמזון).`,
    `${n.toLocaleString("he-IL")} תוצאות חיפוש באליאקספרס לשם ״${phrase}״.`,
  ];
  if (identity?.state === "CONFIRMED") lines.push(`${identity.same} מתוך ${identity.of} התוצאות הראשונות לשם הזה הן מאותה קטגוריה של המוצר בחנות.`);
  return { level, ...HYPE_LEVELS[level], phrase, buzz, listings: n, demand, ...(identity ? { identity } : {}), lines, evidence: evidenceOf({ buzz, listings: n, orders }), ...method };
}

/** One short line to share with a friend (pure): the level and what was measured, nothing promised. */
export function hypeShareText(hype, title = "") {
  if (!hype || hype.level === "MEASURING") return "";
  const name = String(title || "").slice(0, 60);
  return `מד ההייפ של LikeLink2${name ? ` על ${name}` : ""}: ${hype.he}. ${hype.hint}. נמדד עכשיו בגוגל ובאליאקספרס.`;
}
