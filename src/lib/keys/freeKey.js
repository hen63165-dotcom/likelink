// 🔑 The free check key (the owner, 6.12: "בחינם: מפתח לבדיקת מוצר, שעונה אם השוק רווי או פתוח ואם יש עליו באז.
// הוא מוגבל לכמה עשרות בדיקות ביום… רק בתשלום: התחזיות החתומות של הרדאר לפני שהן נפתחות. תעשה ותבנה את זה ככה").
//
// One key per account, free. It answers one question about a product's name or link: is the market open, saturated
// or buzzing, by the radar's own market rule (saturation.js / freshRisers.js unknownCheck, read only): over 2,000
// matching AliExpress listings = SATURATED; tiktok / viral / trending / amazon in Google's US suggestions = BUZZ;
// under both = OPEN; a reading that did not come back = UNMEASURED, never assumed open. A measurement of the moment,
// never a forecast. The radar's sealed forecasts before they open stay for paying subscribers only.
//
// The limits protect the radar itself: every check that is not remembered asks AliExpress through the owner's own
// account, the same account the radar's morning reading uses. So a key has a daily allowance, all free keys together
// have one, and during the morning reading a key is answered only from what was measured in the last 30 minutes.
// Pure: no node module, no network; the server (api/_utils/keysHandler.mjs) and the page (/keys) both read it.

import { SATURATION } from "../growth/saturation.js";

export const FREE_KEY = Object.freeze({
  prefix: "llf_",
  perDay: 50, // checks one key may make each day (Israel time)
  perMinute: 10, // a burst brake per key
  globalPerDay: 1000, // store readings for all free keys together each day: the owner's AliExpress allowance
  perAccount: 1, // one live free key per account; a new one replaces it
  memoryMinutes: 30, // a name or item measured in the last 30 minutes is answered again without asking the store
  // The radar's morning reading (UTC). Starts 05:50 by the morning kick (supabase/ops/radar_kick.sql); the window
  // covers its usual length. A key is answered only from memory then, so the reading has the account to itself.
  morning: Object.freeze({ from: "05:40", to: "07:40" }),
  termsVersion: "keys-2026-12-06",
});

export const MARKET_LINE = SATURATION.maxSimilar; // 2,000

export const KEY_PATH = "/keys";
export const CHECK_PATH = "/api/keys/check";
export const FORECASTS_PATH = "/api/keys/forecasts";
export const PLANS_URL = "https://likelink2.vercel.app/v2-account";

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** The day in Israel for a moment (YYYY-MM-DD): the key's allowance starts again at midnight Israel time. */
export function israelDay(ms) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date(ms));
  const get = (t) => parts.find((p) => p.type === t)?.value || "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

/** The next midnight in Israel after a moment, as an ISO time (when the daily allowance starts again). */
export function nextIsraelMidnight(ms) {
  const today = israelDay(ms);
  for (let h = 1; h <= 26; h += 1) {
    const t = ms + h * 3_600_000;
    if (israelDay(t) !== today) {
      // Step back to the exact minute the day changed.
      let lo = t - 3_600_000;
      let hi = t;
      while (hi - lo > 60_000) { const mid = Math.floor((lo + hi) / 2); if (israelDay(mid) === today) lo = mid; else hi = mid; }
      return new Date(Math.ceil(hi / 60_000) * 60_000).toISOString();
    }
  }
  return new Date(ms + 86_400_000).toISOString();
}

/** A raw free key's shape (the prefix and 43 url-safe characters of 32 random bytes). */
export const isKeyShape = (raw) => /^llf_[A-Za-z0-9_-]{40,64}$/.test(String(raw || ""));

const minutes = (hhmm) => { const [h, m] = String(hhmm).split(":").map(Number); return h * 60 + m; };

/** Is this moment inside the radar's morning reading (UTC)? Returns the window's end as ISO when it is, else null. */
export function morningUntil(ms, { rules = FREE_KEY } = {}) {
  const d = new Date(ms);
  const now = d.getUTCHours() * 60 + d.getUTCMinutes();
  const from = minutes(rules.morning.from);
  const to = minutes(rules.morning.to);
  if (now < from || now >= to) return null;
  const end = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), Math.floor(to / 60), to % 60));
  return end.toISOString();
}

export const VERDICTS = Object.freeze({
  OPEN: Object.freeze({
    he: `מתחת לקו של הרדאר: עד ${MARKET_LINE.toLocaleString("he-IL")} תוצאות חיפוש באליאקספרס לשם, וההשלמות בגוגל בארה״ב שקטות. הביקוש עצמו נמדד בנפרד.`,
    en: `Under the radar's line: up to ${MARKET_LINE.toLocaleString("en-US")} AliExpress search results for the name, and Google's US suggestions are quiet. Demand itself is measured apart.`,
  }),
  SATURATED: Object.freeze({
    he: `מעל הקו של הרדאר: יותר מ־${MARKET_LINE.toLocaleString("he-IL")} תוצאות חיפוש באליאקספרס לשם. זה מספר תוצאות, והביקוש עצמו נמדד בנפרד.`,
    en: `Over the radar's line: more than ${MARKET_LINE.toLocaleString("en-US")} AliExpress search results for the name. A count of results; demand itself is measured apart.`,
  }),
  BUZZ: Object.freeze({
    he: "סימני באז בחיפוש: בגוגל בארה״ב משלימים את השם עם טיקטוק, ויראלי או אמזון (סימן עקיף).",
    en: "Buzz signs in search: Google's US suggestions complete the name with TikTok, viral or Amazon (an indirect sign).",
  }),
  UNMEASURED: Object.freeze({
    he: "המדידה בדרך: אחת הקריאות חזרה ריקה הפעם. אפשר לבדוק שוב בעוד כמה דקות.",
    en: "Still measuring: one of the readings came back empty this time. Check again in a few minutes.",
  }),
});

export const RULE_TEXT = Object.freeze({
  he: `איך קוראים את התווית: SATURATED אומר שנספרו יותר מ־${MARKET_LINE.toLocaleString("he-IL")} תוצאות חיפוש לשם באליאקספרס (הקו של הרדאר); BUZZ אומר שבהשלמות של גוגל בארה״ב מופיעים ליד השם טיקטוק, ויראלי, טרנדי או אמזון; OPEN אומר שהשם מתחת לשניהם; UNMEASURED אומר שקריאה חזרה ריקה. התווית מתארת שתי מדידות של הרגע. המסקנה העסקית נמצאת בשדה conclusion, והיא נשענת גם על מצב הביקוש.`,
  en: `How to read the label: SATURATED means more than ${MARKET_LINE.toLocaleString("en-US")} AliExpress search results were counted for the name (the radar's line); BUZZ means TikTok, viral, trending or Amazon appear beside the name in Google's US suggestions; OPEN means the name is under both; UNMEASURED means a reading came back empty. The label describes two measurements of the moment. The business conclusion is in the conclusion field, and it rests on the demand state too.`,
});

/**
 * The market verdict from one measurement (the hype meter's reading: { level, phrase, buzz, listings }), by the
 * radar's own rule and in its order: saturated first, then buzz, then open; anything missing is UNMEASURED.
 */
export function marketVerdict(hype) {
  const listings = Number.isFinite(hype?.listings) ? hype.listings : null;
  const buzz = Array.isArray(hype?.buzz) ? hype.buzz : null;
  if (!hype || hype.level === "MEASURING" || hype.level === "OTHER_KIND" || listings === null || buzz === null || !hype.phrase) return "UNMEASURED";
  if (listings > MARKET_LINE) return "SATURATED";
  if (buzz.length) return "BUZZ";
  return "OPEN";
}

/** What the measurements allow to conclude (pure): nothing about a market from a results count alone. */
export const LIMITATIONS = Object.freeze([
  "listings: search results the store returns for the name; one seller can hold several; not a count of sellers and not a market size",
  "buzz: words typed beside the name in Google's US suggestions; an indirect sign, not search volume and not activity inside TikTok or Amazon",
  "demand: reported only as BUYERS / FEW / ZERO / NOT_MEASURED, never as a number, and never a count of unique buyers",
  "a missing reading is NOT_MEASURED, never zero and never a sign",
]);
export function conclusionOf(hype, market) {
  if (market === "UNMEASURED") return { state: "INSUFFICIENT_DATA", he: "אחת המדידות חסרה, ולכן הרדאר נמנע מהכרעה.", en: "A reading is missing, so the radar draws no conclusion." };
  const demand = hype?.demand;
  if (!["BUYERS", "FEW", "ZERO"].includes(demand)) return { state: "INSUFFICIENT_DATA", he: "נמדדו מספר התוצאות וסימני החיפוש. הביקוש של המוצר עצמו נמדד רק בבדיקת קישור של מוצר, ולכן הרדאר נמנע מהכרעה עסקית.", en: "The results count and the search signs were measured. The item's own demand is measured only when a product link is checked, so the radar draws no business conclusion." };
  return { state: "OBSERVED_SIGNAL", he: "נמדדו מספר התוצאות, סימני החיפוש ומצב הביקוש. כיוון הביקוש לאורך זמן נמדד בנפרד.", en: "The results count, the search signs and the demand state were measured. The direction of demand over time is measured apart." };
}

/**
 * The public answer of one check (pure). Only the phrase that was measured, the verdict, the two readings and when;
 * never a product's title, price, orders, rating or commission (the magic button's rule).
 */
export function keyAnswer({ kind, phrase, hype, measuredAt, remembered = false, usage }) {
  const market = marketVerdict(hype ? { ...hype, phrase: hype.phrase || phrase } : null);
  const listings = Number.isFinite(hype?.listings) ? hype.listings : null;
  return {
    ok: true,
    input: { kind, phrase: phrase || null },
    // `market` is the radar's own line read as a label (the results count against 2,000, then the search echo). It is
    // a reading of two measurements, never a business conclusion: `conclusion` says what can be concluded.
    market,
    verdict: { he: VERDICTS[market].he, en: VERDICTS[market].en },
    conclusion: conclusionOf(hype, market),
    demand: ["BUYERS", "FEW", "ZERO"].includes(hype?.demand) ? hype.demand : "NOT_MEASURED",
    evidence: Array.isArray(hype?.evidence) ? hype.evidence.filter((e) => e.id === "buzz" || e.id === "listings").map((e) => ({ id: e.id, type: e.type, kind: e.kind, source: e.source, status: e.status, value: e.value ?? null })) : [],
    method: hype?.method || null,
    limitations: LIMITATIONS,
    measured: {
      listings,
      listingsFrom: "aliexpress",
      buzz: Array.isArray(hype?.buzz) ? hype.buzz.slice(0, 4) : null,
      buzzFrom: "google_us_suggestions",
    },
    measuredAt,
    remembered: Boolean(remembered),
    rule: { he: RULE_TEXT.he, en: RULE_TEXT.en },
    note: { he: "מדידה של הרגע, כפי שנקראה עכשיו.", en: "A measurement of the moment, as read now." },
    forecasts: "paid_only",
    usage,
  };
}

/** The usage record of a day, started again when the day changed. */
export function usageOf(stored, day) {
  const ok = stored && typeof stored === "object" && stored.day === day;
  return { day, total: ok && Number.isFinite(stored.total) ? stored.total : 0, keys: ok && stored.keys && typeof stored.keys === "object" ? { ...stored.keys } : {}, mem: ok && stored.mem && typeof stored.mem === "object" ? { ...stored.mem } : {} };
}

/** What a key may do now: { allowed, reason } — the key's own day first, then (for a new reading) all keys together. */
export function allowance(usage, keyId, { needsStore, rules = FREE_KEY } = {}) {
  const mine = Number(usage?.keys?.[keyId]) || 0;
  if (mine >= rules.perDay) return { allowed: false, reason: "daily_limit" };
  if (needsStore && (Number(usage?.total) || 0) >= rules.globalPerDay) return { allowed: false, reason: "service_busy" };
  return { allowed: true };
}

/** The usage after one answered check. */
export function usageAfter(usage, keyId, { readStore }) {
  const keys = { ...(usage.keys || {}), [keyId]: (Number(usage.keys?.[keyId]) || 0) + 1 };
  return { day: usage.day, total: (Number(usage.total) || 0) + (readStore ? 1 : 0), keys, mem: { ...(usage.mem || {}) } };
}

/**
 * Reads from the radar's own memory and board (14.12): they ask the store nothing, so they neither use the 50
 * measurements a day nor the shared store allowance, and are answered during the radar's morning reading too.
 * Their own count per key and day keeps one key from emptying the database's free allowance.
 */
export function memoryAllowance(usage, keyId, { perDay }) {
  return (Number(usage?.mem?.[keyId]) || 0) >= perDay ? { allowed: false, reason: "memory_daily_limit" } : { allowed: true };
}
export function usageAfterMemory(usage, keyId) {
  return { day: usage.day, total: Number(usage.total) || 0, keys: { ...(usage.keys || {}) }, mem: { ...(usage.mem || {}), [keyId]: (Number(usage.mem?.[keyId]) || 0) + 1 } };
}

export const ERRORS = Object.freeze({
  key_required: { he: "הבדיקה עובדת עם מפתח: מוסיפים את הכותרת Authorization: Bearer <המפתח>.", en: "The check works with a key: send Authorization: Bearer <your key>." },
  invalid_key: { he: "המפתח הזה סגור: הוא בוטל או הוקלד בטעות. אפשר להנפיק מפתח חדש בעמוד המפתחות.", en: "This key is closed: revoked or mistyped. Get a new one on the keys page." },
  daily_limit: { he: `הגעתם ל־${FREE_KEY.perDay} הבדיקות של היום. המכסה מתחילה מחדש בחצות, שעון ישראל.`, en: `You reached today's ${FREE_KEY.perDay} checks. The allowance starts again at midnight, Israel time.` },
  memory_daily_limit: { he: "הגעתם למכסת הקריאות מהזיכרון של היום. המכסה מתחילה מחדש בחצות, שעון ישראל.", en: "You reached today's allowance of reads from the memory. It starts again at midnight, Israel time." },
  bad_url: { he: "שלחו url של https עם שם מתחם ציבורי, בלי פורט ובלי סיסמה.", en: "Send an https url with a public host name, no port and no credentials." },
  bad_items: { he: "שלחו items: עד 20 מספרי פריט של אליאקספרס.", en: "Send items: up to 20 AliExpress item numbers." },
  bad_outcome: { he: "שלחו outcome: stocked, sold, not_sold או skipped.", en: "Send outcome: stocked, sold, not_sold or skipped." },
  item_required: { he: "שלחו מספר פריט של אליאקספרס.", en: "Send an AliExpress item number." },
  alerts_not_ready: { he: "ההתראות עוד בהכנה בשרת. אפשר לנסות שוב מאוחר יותר.", en: "Alerts are being set up on the server. Try again later." },
  bad_cost: { he: "שלחו כל עלות כמספר מאפס ומעלה (אחוזים עד 100, מרווח עד 95).", en: "A cost is not valid: a number from 0 (percent up to 100, margin up to 95)." },
  since_required: { he: "שלחו since=<YYYY-MM-DD>: מאיזה יום להשוות.", en: "Send since=<YYYY-MM-DD>: the day to compare from." },
  service_busy: { he: "המכסה המשותפת של היום נגמרה. אפשר לבדוק שוב מחר.", en: "Today's shared allowance is used up. Try again tomorrow." },
  radar_morning: { he: "הרדאר באמצע קריאת הבוקר. בשעה הזו עונים רק ממדידות של חצי השעה האחרונה; אפשר לבדוק שוב בסוף הקריאה.", en: "The radar is in its morning reading. Until it ends, only readings from the last 30 minutes are answered." },
  rate_limited: { he: `עד ${FREE_KEY.perMinute} בדיקות בדקה. אפשר לנסות שוב בעוד רגע.`, en: `Up to ${FREE_KEY.perMinute} checks a minute. Try again in a moment.` },
  no_words: { he: "צריך שם של מוצר באנגלית, שם בעברית שהמילון של הרדאר מכיר, או קישור למוצר.", en: "Send a product name, or a link to a product page." },
  short_link: { he: "קישור מקוצר: שלחו את הקישור המלא לדף המוצר, או את שם המוצר.", en: "A short link: send the full product page link, or the product's name." },
  social_link: { he: "קישור לסרטון או לפוסט: שלחו את שם המוצר.", en: "A video or post link: send the product's name." },
  store_not_returned: { he: "אליאקספרס עונה עכשיו בלי המוצר הזה. אפשר לנסות שוב בעוד כמה דקות.", en: "AliExpress answered without this product now. Try again in a few minutes." },
  store_connection_required: { he: "הבדיקה סגורה זמנית.", en: "The check is closed for now." },
  forecasts_paid_only: { he: "התחזיות החתומות של הרדאר לפני שהן נפתחות זמינות רק למנויים בתשלום.", en: "The radar's sealed forecasts before they open are for paying subscribers only." },
});

/** The terms a person accepts when taking a key: short, what IS, in both languages. */
export const KEY_TERMS = Object.freeze({
  version: FREE_KEY.termsVersion,
  he: Object.freeze([
    "המפתח אישי. שומרים אותו בשרת שלכם, ומחליפים אותו בעמוד המפתחות כשצריך.",
    `עד ${FREE_KEY.perDay} בדיקות ביום, ועד ${FREE_KEY.perMinute} בדקה. המכסה מתחילה מחדש בחצות, שעון ישראל.`,
    "כל תשובה היא מדידה של הרגע: מספר המודעות הדומות באליאקספרס וההשלמות של גוגל בארה״ב, כפי שנקראו ברגע הבדיקה.",
    "התשובות לשימוש שלכם. מכירה הלאה שלהן, או מאגר שנבנה מהן, רק בהסכם בכתב עם LikeLink.",
    "התחזיות החתומות של הרדאר לפני שהן נפתחות זמינות רק למנויים בתשלום.",
    "נשמרים רק מספר החשבון, טביעת אצבע של המפתח ומספר הבדיקות של כל יום. המפתח עצמו מוצג פעם אחת ונשאר רק אצלכם. מה שבדקתם נשמר בזיכרון של השרת לחצי שעה בלבד.",
    "מפתח שמשמש בניגוד לתנאים האלה נעצר.",
  ]),
  en: Object.freeze([
    "The key is personal. Keep it on your own server, and replace it on the keys page when needed.",
    `Up to ${FREE_KEY.perDay} checks a day and ${FREE_KEY.perMinute} a minute. The allowance starts again at midnight, Israel time.`,
    "Every answer is a measurement of the moment: the number of similar AliExpress listings and Google's US suggestions, as read at the moment of the check.",
    "The answers are for your own use. Reselling them, or building a database from them, only by written agreement with LikeLink.",
    "The radar's sealed forecasts before they open are for paying subscribers only.",
    "Kept: your account number, a fingerprint of the key and each day's count of checks. The key itself is shown once and stays with you. What you checked stays in the server's memory for 30 minutes only.",
    "A key used against these terms is stopped.",
  ]),
});

export const isDay = (d) => DAY.test(String(d || ""));
