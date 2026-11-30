// 🧪 The live trap check on the home page and /en (the owner, 29.11: "a visitor types a product name or pastes a
// link and gets, within seconds, a saturation / trap reading from the radar's trap engine"). It asks the magic
// button's existing, rate-limited door (/api/store?mode=magic: `u=` a link, `q=` words, then `hype=` the item) and
// turns its measured level into a reading. The same two measures V2's trap warnings rest on — how many listings
// already sell the item's own name, and whether the world already searches it with a buzz word — measured now.
// A reading is a measurement of this moment, never a sealed forecast: the sealed ones are in the proof book.
// Words follow the owner's rules (what IS, no "לא"/"אין"). Pure (the page does the fetching). /en's copy:
// public/en-check.js (a test keeps the two readings equal).

export const TELEGRAM = "https://t.me/likelink_deals";

export const TRAP_READINGS = Object.freeze({
  EVERYWHERE: Object.freeze({
    tone: "trap",
    he: "⚠️ סימני מלכודת: כבר בכל מקום",
    en: "⚠️ Trap signs: already everywhere",
    hintHe: "הרבה מוכרים כבר מוכרים אותו והרשתות מדברות עליו. כאן הכניסה מאוחרת.",
    hintEn: "Many sellers already sell it and the networks talk about it. Entering here is late.",
  }),
  BUZZING: Object.freeze({
    tone: "hype",
    he: "🚀 באז שמתחיל",
    en: "🚀 The buzz is starting",
    hintHe: "הרשתות מדברות עליו ועוד יחסית מעט מוכרים. כדאי לראות שהביקוש מחזיק לפני מלאי גדול.",
    hintEn: "The networks talk about it and relatively few sellers have it. Worth seeing demand hold before a big stock.",
  }),
  KNOWN: Object.freeze({
    tone: "saturated",
    he: "🏪 שוק רווי",
    en: "🏪 A saturated market",
    hintHe: "הרבה מוכרים כבר מוכרים אותו, והרשתות שקטות סביבו כרגע.",
    hintEn: "Many sellers already sell it, and the networks are quiet around it right now.",
  }),
  EARLY: Object.freeze({
    tone: "early",
    he: "🌱 מוקדם",
    en: "🌱 Early",
    hintHe: "יש לו קונים, מעט מוכרים, והרשתות עוד שקטות.",
    hintEn: "It has buyers, few sellers, and the networks are still quiet.",
  }),
  QUIET: Object.freeze({
    tone: "quiet",
    he: "🤫 עוד שקט",
    en: "🤫 Still quiet",
    hintHe: "מעט מוכרים, והרשתות שקטות סביבו.",
    hintEn: "Few sellers, and the networks are quiet around it.",
  }),
  MEASURING: Object.freeze({
    tone: "measuring",
    he: "⏳ נמדד עכשיו",
    en: "⏳ Being measured",
    hintHe: "חלק מהמדידה עוד בדרך. בדיקה נוספת בעוד דקה תשלים אותה.",
    hintEn: "Part of the measurement is on its way. Another check in a minute completes it.",
  }),
});

const LINK = /^https?:\/\/[^\s]*aliexpress\.[a-z.]+\/\S*$/i;
const MAX_WORDS = 80;

/** What the visitor typed: an AliExpress link (checked by its item), words (found first), or nothing usable. */
export function inputOf(text) {
  const t = String(text || "").trim();
  if (!t) return { kind: "empty" };
  const link = t.split(/\s+/).find((w) => LINK.test(w));
  if (link) return { kind: "link", url: `/api/store?mode=magic&u=${encodeURIComponent(link)}` };
  if (/^https?:\/\//i.test(t)) return { kind: "other_link" };
  const words = t.replace(/\s+/g, " ").slice(0, MAX_WORDS);
  return { kind: "words", url: `/api/store?mode=magic&q=${encodeURIComponent(words)}` };
}

/** The item a first answer points at (the check's report, or the first item found for the words), else null. */
export function itemOf(answer) {
  const id = String(answer?.report?.item?.id || answer?.items?.[0]?.id || "");
  return /^\d{6,20}$/.test(id) ? id : null;
}

export const hypeUrl = (id) => `/api/store?mode=magic&hype=${encodeURIComponent(id)}`;

/** The reading the page shows for the hype door's answer (a missing or malformed answer reads as being measured). */
export function readingOf(answer) {
  const h = answer?.hype;
  const level = Object.prototype.hasOwnProperty.call(TRAP_READINGS, h?.level) ? h.level : "MEASURING";
  const r = TRAP_READINGS[level];
  return {
    level,
    ...r,
    phrase: typeof h?.phrase === "string" ? h.phrase.slice(0, 80) : null,
    listings: Number.isFinite(h?.listings) ? h.listings : null,
    networks: Array.isArray(h?.buzz) ? h.buzz.filter((x) => typeof x === "string").slice(0, 6) : [],
  };
}

/** Why a check could not finish, in the owner's words (what to do next). */
export function stopOf(answer, input) {
  if (input?.kind === "empty") return { he: "כתבי שם של מוצר או הדביקי קישור מאליאקספרס.", en: "Type a product name or paste an AliExpress link." };
  if (input?.kind === "other_link") return { he: "הבדיקה קוראת קישורים מאליאקספרס. אפשר גם לכתוב את שם המוצר.", en: "The check reads AliExpress links. You can also type the product's name." };
  if (answer?.reason === "rate_limited") return { he: "הרבה בדיקות בדקה האחרונה. אפשר לנסות שוב בעוד דקה.", en: "Many checks in the last minute. Try again in a minute." };
  if (answer?.reason === "no_words") return { he: "המילים האלה חסרות במילון של הבדיקה. נסי שם אחר או הדביקי קישור.", en: "These words are missing from the check's dictionary. Try another name or paste a link." };
  return { he: "החנות עוד מחזירה תשובה. אפשר לנסות שוב בעוד רגע.", en: "The store is still answering. Try again in a moment." };
}

// 🚦 The traffic light (the owner, 30.11: "a clear coloured mark, one everyday sentence, one next step"): each measured
// level → green / yellow / red (grey while measuring) and the bottom line in plain words. Measured now, never a forecast.
export const LIGHTS = Object.freeze({
  EARLY: Object.freeze({ light: "green", he: "השוק עוד פתוח: יש קונים, מעט מוכרים, והרשתות שקטות.", en: "The market is still open: buyers, few sellers, quiet networks." }),
  QUIET: Object.freeze({ light: "yellow", he: "עוד שקט: מעט מוכרים, ומעט קונים בינתיים.", en: "Still quiet: few sellers, and few buyers so far." }),
  BUZZING: Object.freeze({ light: "yellow", he: "הבאז מתחיל: כדאי לראות שהביקוש מחזיק לפני מלאי.", en: "The buzz is starting: see that demand holds before stocking up." }),
  KNOWN: Object.freeze({ light: "red", he: "שוק רווי: הרבה מוכרים כבר מוכרים אותו.", en: "A saturated market: many sellers already sell it." }),
  EVERYWHERE: Object.freeze({ light: "red", he: "כבר בכל מקום: הכניסה כאן מאוחרת.", en: "Everywhere already: entering here is late." }),
  MEASURING: Object.freeze({ light: "grey", he: "המדידה עוד בדרך. בדיקה נוספת בעוד דקה תשלים אותה.", en: "The measurement is on its way. Another check in a minute completes it." }),
});
export const LIGHT_NAMES = Object.freeze({ green: ["ירוק", "Green"], yellow: ["צהוב", "Yellow"], red: ["אדום", "Red"], grey: ["נמדד", "Measuring"] });

/** The light for a reading (a level the table lacks reads as measuring). */
export const lightOf = (level) => LIGHTS[Object.prototype.hasOwnProperty.call(LIGHTS, level) ? level : "MEASURING"];

/** "Try a live example": a real listing on the site's own shelf, checked live like any other link. */
export const EXAMPLE_LINK = "https://www.aliexpress.com/item/1005007382224504.html";

/** The one next step after a reading: the full check of the same item on the magic button. */
export const nextStepUrl = (id) => (/^\d{6,20}$/.test(String(id || "")) ? `/magic?u=${encodeURIComponent(`https://www.aliexpress.com/item/${id}.html`)}` : "/magic");

/** The gold envelope's line for the home page, from the pulse's `gold` field (never a product, never a signal). */
export function goldLine(g, dmy = (d) => d) {
  if (!g || typeof g !== "object") return null;
  const area = typeof g.area === "string" && g.area ? g.area : null;
  if (g.state === "open") return { state: "open", he: `מעטפת הזהב של ${dmy(g.d)} פתוחה לבלעדיות · נפתחת לציבור ב־${dmy(g.opens)}`, en: `The gold envelope of ${g.d} is open for exclusivity · it opens to everyone on ${g.opens}`, area };
  if (g.state === "exclusive") return { state: "exclusive", he: `מעטפת הזהב של ${dmy(g.d)} ננעלה בלעדית עד ${dmy(g.until)} · נפתחת לציבור ב־${dmy(g.opens)}`, en: `The gold envelope of ${g.d} is held exclusively until ${g.until} · it opens to everyone on ${g.opens}`, area };
  if (g.state === "opened") return { state: "opened", he: `מעטפת הזהב של ${dmy(g.d)} נפתחה ב־${dmy(g.opens)}, והציון שלה בספר ההוכחות`, en: `The gold envelope of ${g.d} opened on ${g.opens}; its grade is in the proof book`, area };
  if (g.state === "quiet") return { state: "quiet", he: "היום עוד שקט · מעטפת הזהב הבאה נחתמת כשכל הסימנים מסכימים", en: "A quiet day · the next gold envelope is sealed when every signal agrees", area: null };
  if (g.state === "no_lock") return { state: "no_lock", he: "בוקר NO-LOCK: הקלט היה חלקי, ומעטפת הזהב הבאה נחתמת בבוקר שלם", en: "A NO-LOCK morning: the input was partial; the next gold envelope is sealed on a complete morning", area: null };
  return null;
}
