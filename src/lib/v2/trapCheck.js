// The live trap check on the home page and /en (the owner, 29.11: "a visitor types a product name or pastes a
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
    he: "כולם כבר מוכרים אותו",
    en: "Everyone sells it already",
    hintHe: "הרבה מוכרים כבר מוכרים אותו והרשתות מדברות עליו. כאן הכניסה מאוחרת.",
    hintEn: "Many sellers already sell it and the networks talk about it. Entering here is late.",
  }),
  BUZZING: Object.freeze({
    tone: "hype",
    he: "מוצר בעלייה",
    en: "A product on the rise",
    hintHe: "יש עניין ראשוני ועוד יחסית מעט מוכרים. מומלץ לעקוב לפני הזמנת מלאי.",
    hintEn: "Early interest and relatively few sellers. Worth watching before you order stock.",
  }),
  KNOWN: Object.freeze({
    tone: "saturated",
    he: "השוק כבר צפוף",
    en: "The market is already crowded",
    hintHe: "הרבה מוכרים כבר מוכרים אותו, וקשה לבלוט.",
    hintEn: "Many sellers already sell it, and standing out is hard.",
  }),
  EARLY: Object.freeze({
    tone: "early",
    he: "יש מקום להיכנס",
    en: "Room to enter",
    hintHe: "יש קונים ומעט מוכרים, והרשתות עוד שקטות.",
    hintEn: "There are buyers, few sellers, and the networks are still quiet.",
  }),
  QUIET: Object.freeze({
    tone: "quiet",
    he: "עוד מוקדם",
    en: "Still early",
    hintHe: "מעט קונים ומעט מוכרים בינתיים.",
    hintEn: "Few buyers and few sellers so far.",
  }),
  MEASURING: Object.freeze({
    tone: "measuring",
    he: "הבדיקה נמשכת",
    en: "Still checking",
    hintHe: "חלק מהבדיקה עוד בדרך. נסו שוב בעוד דקה.",
    hintEn: "Part of the check is on its way. Try again in a minute.",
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

// The traffic light (the owner, 30.11: "a clear coloured mark, one everyday sentence, one next step"): each measured
// level → green / yellow / red (grey while measuring) and the bottom line in plain words. Measured now, never a forecast.
export const LIGHTS = Object.freeze({
  EARLY: Object.freeze({ light: "green", he: "יש קונים ומעט מוכרים, והרשתות עוד שקטות.", en: "There are buyers, few sellers, and the networks are still quiet." }),
  QUIET: Object.freeze({ light: "yellow", he: "עוד מוקדם: מעט קונים ומעט מוכרים, כדאי לעקוב לפני שמזמינים מלאי.", en: "Still early: few buyers and few sellers, worth watching before you order stock." }),
  BUZZING: Object.freeze({ light: "yellow", he: "מוצר בעלייה: יש עניין ראשוני, מומלץ לעקוב לפני הזמנת מלאי.", en: "A product on the rise: early interest, worth watching before you order stock." }),
  KNOWN: Object.freeze({ light: "red", he: "הרבה מוכרים כבר מוכרים אותו, וקשה לבלוט.", en: "Many sellers already sell it, and standing out is hard." }),
  EVERYWHERE: Object.freeze({ light: "red", he: "כולם כבר מוכרים ומדברים עליו: הכניסה כאן מאוחרת.", en: "Everyone already sells it and talks about it: entering here is late." }),
  MEASURING: Object.freeze({ light: "grey", he: "הבדיקה עוד נמשכת. נסו שוב בעוד דקה.", en: "The check is still running. Try again in a minute." }),
});
export const LIGHT_NAMES = Object.freeze({ green: ["יש מקום להיכנס", "Room to enter"], yellow: ["כדאי לעקוב", "Worth watching"], red: ["השוק כבר צפוף", "The market is crowded"], grey: ["בבדיקה", "Checking"] });

/** The light for a reading (a level the table lacks reads as measuring). */
export const lightOf = (level) => LIGHTS[Object.prototype.hasOwnProperty.call(LIGHTS, level) ? level : "MEASURING"];

/** "Try a live example": a real listing on the site's own shelf, checked live like any other link. */
export const EXAMPLE_LINK = "https://www.aliexpress.com/item/1005007382224504.html";

/**
 * The quick-tap samples under the check (the owner, 30.11: "three small real product pictures; a tap runs the
 * live check"): real listings on the site's own shelf, each with a picture the site ships itself (the seller's
 * own photo or video frame; never a picture made by us), checked live like any pasted link.
 */
export const SAMPLES = Object.freeze([
  Object.freeze({ item: "1005004921269497", from: "p-live-03", img: "/samples/p-live-03.jpg", he: "צמיד טניס", en: "Tennis bracelet" }),
  Object.freeze({ item: "1005009615326128", from: "p-live-04", img: "/samples/p-live-04.jpg", he: "שרשרת יד", en: "Hand chain" }),
  Object.freeze({ item: "1005007011405828", from: "ae-1005007011405828", img: "/samples/ae-1005007011405828.jpg", he: "מרסס שמן", en: "Oil sprayer" }),
]);
export const sampleLink = (item) => `https://www.aliexpress.com/item/${item}.html`;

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
