// The English radar page's words for what the frozen engine writes in Hebrew only (the owner, 2.12: "/en is all
// English, /radar is all Hebrew"). Display layer only: the board the engine sealed is never changed; the English
// page draws a copy in which every fixed label and every evidence line the engine writes from a template is said
// in English, with the same numbers and dates. A Hebrew line with no English template here (a seller's Hebrew
// title, a free-text note) is left out of the English page, so the page says only what it can say in English.
import { COUNTRY_NAMES } from "../growth/runReceipt.js";
import { STAGE_LABELS, displayName } from "./signals.js";

export const HEBREW = /[֐-׿]/;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "30.11" → "Nov 30"; anything else as it is. */
export function enDay(x) {
  const m = /^(\d{1,2})\.(\d{1,2})$/.exec(String(x || "").trim());
  return m && +m[2] >= 1 && +m[2] <= 12 ? `${MONTHS[+m[2] - 1]} ${+m[1]}` : String(x || "");
}
const days = (s) => String(s).replace(/(\d{1,2})\.(\d{1,2})(?!\d)/g, (_, d, m) => enDay(`${d}.${m}`)).replace(/–/g, " – ");

// Country names as the engine writes them in Hebrew → English.
const COUNTRY_EN = Object.fromEntries(Object.values(COUNTRY_NAMES).map(([he, en]) => [he, en]));
COUNTRY_EN["יוטיוב"] = "YouTube";
const countries = (list) => list.split(/,\s*/).map((c) => COUNTRY_EN[c.trim()] || null);

/** Every fixed label the engine writes in Hebrew, said in English (positive wording). */
export const LABELS = Object.freeze({
  // stage, acceleration, life cycle
  "בעלייה": "Rising", "יציב": "Steady", "בשיא": "At peak", "דועך": "Cooling", "בבדיקה": "Early readings", "מתחיל לצמוח": "Starting to grow",
  "מאט": "Slowing", "מאיץ": "Accelerating", "יורד": "Declining", "אין מספיק היסטוריה": "History still building",
  "מתהווה": "Emerging", "מתפשט (כבר מתחיל בארץ)": "Spreading (starting in Israel)", "רווי": "Saturated", "עוד לא ידוע": "Still building a reading",
  "מאיץ בעולם": "Accelerating worldwide", "בירידה": "Declining", "מתקרר": "Cooling", "חם עכשיו": "Hot now", "נמכר הרבה, לא עולה": "Sells a lot, flat",
  // the action
  "אין פריט שעובר את הכללים שלנו": "Waiting for a listing that passes our rules", "לעקוב": "Watch", "לא עכשיו: ההזמנות יורדות": "Later: orders are falling",
  "רווי: כבר יש לכולם, לא להשקיע עכשיו": "Saturated: widely sold already", "לחכות למדידה הבאה": "Wait for the next reading",
  // confidence
  "ודאות גבוהה": "High confidence", "ודאות בינונית": "Medium confidence", "ודאות נמוכה": "Low confidence",
  // Israel and the world
  "עוד לא מחפשים בעברית": "Still quiet in Hebrew search", "כבר מחפשים בארץ": "Already searched in Israel", "מתחיל להגיע": "Starting to arrive in Israel",
  "שקט": "Quiet", "לא ודאי": "One source so far", "לא נבדק": "Measurement on its way", "חלון פתוח": "Window open", "כבר כאן": "Already here",
  "החלון נסגר": "Window closing", "חלון סגור": "Window closed",
  "בטרנדים של גוגל היום": "In Google's trending searches today", "מתפשט בעולם": "Spreading worldwide", "מתחילים לחפש בעולם": "First searches worldwide",
  "מחפשים בהרבה מדינות": "Searched in many countries", "עוד לא מחפשים בעולם": "Still quiet worldwide", "עוד לא נמדד בעולם": "Worldwide reading on its way",
  // the item checks
  "מוצר אמיתי מהחנות (מספר פריט ושם)": "A real store listing (item number and name)", "תמונה אמיתית של המוכר": "The seller's real photo",
  "קישור שותפים תקין לאליאקספרס": "A working AliExpress affiliate link", "מחיר עדכני בשקלים מהחנות": "A current shekel price from the store",
  "נשלח לישראל (החיפוש נעשה עם משלוח לישראל)": "Ships to Israel (searched with shipping to Israel)", "יש סרטון של המוכר (חומר לרילס)": "The seller has a video (reel material)",
  "החנות משלמת עמלת שותפים על הפריט": "The store pays an affiliate commission on it", "ההזמנות מאיצות השבוע": "Orders accelerate this week",
  "עוד לא נפוץ בחיפושים בישראל": "Still rare in Israeli searches", "הסוג כולו בעלייה באליאקספרס": "The whole kind is rising on AliExpress",
  // reasons and notes
  "שם של מותג או דמות (באליאקספרס: חיקוי)": "A brand or character name (on AliExpress: an imitation)",
  "ביוטיוב כבר יש סרטונים ראשונים מהשבוע": "YouTube already has first videos this week", "ביוטיוב שקט מוחלט": "YouTube fully quiet",
  "הקצב מאט.": "The pace is slowing.", "ההזמנות יורדות.": "Orders are falling.", "הפריט עצמו מאיץ השבוע.": "The listing itself accelerates this week.",
  "כבר מחפשים את זה בישראל: תחרות של מוכרים ותוכן.": "Already searched in Israel: competition from sellers and content.",
  "עוד לא הזדמנות מאומתת: חסרות ראיות (ראו למטה).": "An opportunity still being verified: evidence on its way (see below).",
  "בעולם מזמינים ובעברית עוד לא מחפשים: כדאי לבדוק גם אם כבר מוכרים את זה בחנויות בארץ.": "The world orders it and Hebrew search is still quiet: worth checking Israeli shops too.",
  "בישראל מתחילים לחפש את זה: החלון נסגר בקרוב.": "Israel starts searching for it: the window is closing.",
  "בישראל עוד לא מחפשים את זה בעברית (גוגל ויוטיוב).": "Hebrew search in Israel is still quiet (Google and YouTube).",
  "פער ישראל לא נמדד לסוג הזה": "The Israel gap is still to be measured for this kind",
  "המחיר החציוני עלה ב־": "The median price rose by ",
  "כבר גדול: מי שמגיע עכשיו מגיע מאוחר.": "Already big: arriving now means arriving late.",
  "קצב ההזמנות של הפריט: נמדד פעם אחת, הכיוון יופיע אחרי מדידה נוספת.": "The listing's order pace: read once; the direction shows after one more reading.",
  "נמדד פעם אחת. צריך עוד מדידה (לפחות יומיים) כדי לראות כיוון.": "Read once. One more reading (two days apart at least) shows the direction.",
});

const STAGE_WORD = { "מתחיל לצמוח": "Starting to grow", "יציב": "Steady", "מאט": "Slowing", "מאיץ": "Accelerating", "יורד": "Declining" };
const ISRAEL_WORD = (s) => LABELS[s] || null;

/** Evidence lines the engine writes from a template: [pattern, English]. */
const PATTERNS = [
  [/^קצב ההזמנות בין (\S+) ל־(\S+): (\S+) בשבוע \(חציון של (\d+) פריטים שנמדדו בשני הימים\)\.$/, (m) => `Order pace between ${enDay(m[1])} and ${enDay(m[2])}: ${m[3]} a week (median of ${m[4]} items read on both days).`],
  [/^(\d+%) מהפריטים עלו, לא רק פריט אחד\.$/, (m) => `${m[1]} of the items rose, beyond a single listing.`],
  [/^הזמנות ב־(\d+) הימים האחרונים ב־(\d+) הפריטים המובילים: ([\d,]+) ← ([\d,]+)\.$/, (m) => `Orders in the last ${m[1]} days across the top ${m[2]} items: ${m[3]} → ${m[4]}.`],
  [/^מוכרים נכנסים: (\d[\d,]*) מודעות חדשות בין (\S+) ל־(\S+) \((\S+) בשבוע\)\.$/, (m) => `Sellers coming in: ${m[1]} new listings between ${enDay(m[2])} and ${enDay(m[3])} (${m[4]} a week).`],
  [/^המחיר החציוני ירד ב־(\S+): יותר מוכרים מתחרים\.$/, (m) => `The median price fell ${m[1]}: more sellers compete.`],
  [/^המחיר החציוני עלה ב־(\S+)\.$/, (m) => `The median price rose ${m[1]}.`],
  [/^מחפשים את זה ב: (.+) \((\S+)\)\.$/, (m) => { const c = countries(m[1]); return c.every(Boolean) ? `Searched in: ${c.join(", ")} (${enDay(m[2])}).` : null; }],
  [/^לפני \((\S+)\): ב־(\d+) מקורות; היום: ב־(\d+)\.$/, (m) => `Before (${enDay(m[1])}): ${m[2]} sources; today: ${m[3]}.`],
  [/^באז ברשתות, בהשלמות החיפוש: (.+) \((\S+)\)\.$/, (m) => `Social buzz in search suggestions: ${m[1].replace(/אמזון/g, "Amazon").replace(/טיקטוק/g, "TikTok").replace(/ויראלי/g, "viral").replace(/\(גוגל\)/g, "(Google)").replace(/\(יוטיוב\)/g, "(YouTube)")} (${enDay(m[2])}).`],
  [/^(גוגל|יוטיוב) בישראל, בעברית \(״[^״]*״\): (.+) \((\S+)\)\.$/, (m) => {
    const what = { "אין עדיין השלמות לחיפוש": "no search completions yet", "מופיעות השלמות ראשונות לחיפוש": "first search completions", "הרבה השלמות לחיפוש, כלומר מחפשים את זה": "many search completions: people search for it" }[m[2]];
    return what ? `${m[1] === "גוגל" ? "Google" : "YouTube"} in Israel, in Hebrew: ${what} (${enDay(m[3])}).` : null;
  }],
  [/^גוגל בארה״ב, באנגלית: (.+) \((\S+)\)\.$/, (m) => {
    const what = { "מחפשים את זה": "people search for it", "מופיעות השלמות ראשונות": "first completions", "אין עדיין השלמות לחיפוש": "no search completions yet" }[m[1]];
    return what ? `Google in the US, in English: ${what} (${enDay(m[2])}).` : null;
  }],
  [/^(מתחיל לצמוח|יציב|מאט|מאיץ|יורד): (\S+) בשבוע בהזמנות של (\d+) יום \(([^,]+), (\d+) מדידות, אליאקספרס\)$/, (m) => `${STAGE_WORD[m[1]]}: ${m[2]} a week in ${m[3]}-day orders (${days(m[4])}, ${m[5]} readings, AliExpress)`],
  [/^(מתחיל לצמוח|יציב|מאט|מאיץ|יורד) באליאקספרס: (\S+) בשבוע \(([^)]+)\)\.$/, (m) => `${STAGE_WORD[m[1]]} on AliExpress: ${m[2]} a week (${days(m[3])}).`],
  [/^בישראל: (.+) \((ודאות \S+)\) — גוגל ויוטיוב בעברית$/, (m) => (ISRAEL_WORD(m[1]) ? `In Israel: ${ISRAEL_WORD(m[1])} (${LABELS[m[2]]}) — Google and YouTube in Hebrew` : null)],
  [/^רק (\d+) אירועים באתר ב־(\d+) יום \(צריך (\d+)\)$/, (m) => `${m[1]} site events in ${m[2]} days so far (${m[3]} needed)`],
  [/^אין מספיק היסטוריה \((\d+) מדידות\)$/, (m) => `History still building (${m[1]} readings)`],
  [/^הקצב עלה מ־(\S+) ל־(\S+) בשבוע בין חצי המדידות הראשון לשני\.$/, (m) => `The pace moved from ${m[1]} to ${m[2]} a week between the first and second half of the readings.`],
  [/^עלייה לא עקבית \((\S+) מהימים עלו\)\.$/, (m) => `An uneven rise (${m[1]} of the days rose).`],
  [/^מ־₪([\d.,]+) באליאקספרס, עם משלוח לישראל$/, (m) => `From ₪${m[1]} on AliExpress, shipping to Israel`],
  [/^הזמנות ב־(\d+) יום של הפריט: ([\d,]+) ב־(\S+) ← ([\d,]+) ב־(\S+) \((\S+) בשבוע\)\.$/, (m) => `The listing's ${m[1]}-day orders: ${m[2]} on ${enDay(m[3])} → ${m[4]} on ${enDay(m[5])} (${m[6]} a week).`],
  [/^שם המוצר בחנות תואם לסוג \(למשל ״[^״]*״ בשם\)$/, () => "The store's name matches the kind"],
  [/^שביעות רצון של (\S+) ומעלה \(המספר לא מוצג\)$/, (m) => `Satisfaction of ${m[1]} or more (the number stays private)`],
  [/^([\d,]+) הזמנות ומעלה ב־(\d+) יום$/, (m) => `${m[1]}+ orders in ${m[2]} days`],
  [/^מחיר עד ₪([\d,]+)$/, (m) => `Price up to ₪${m[1]}`],
  [/^קצב של (\S+) או יותר בשבוע$/, (m) => `A pace of ${m[1]} or more a week`],
  [/^פחות מ־([\d,]+) מודעות דומות באליאקספרס$/, (m) => `Under ${m[1]} similar listings on AliExpress`],
  [/^ההאצה החזיקה (\S+) או יותר גם במדידה הקודמת$/, (m) => `The acceleration held ${m[1]} or more in the reading before too`],
  [/^עוד קטן מאוד: פחות מ־([\d,]+) הזמנות בחודש$/, (m) => `Still very small: under ${m[1]} orders a month`],
  [/^([\d,]+) מודעות חדשות או יותר באותו סוג$/, (m) => `${m[1]} or more new listings of the same kind`],
  [/^החציון עולה ב־(\S+) או יותר בשבוע$/, (m) => `The median rises ${m[1]} or more a week`],
  [/^פחות מ־([\d,]+) הזמנות יחד$/, (m) => `Under ${m[1]} orders together`],
];

/** The English of one Hebrew line the engine writes, or null when the page has no English template for it. */
export function toEnglish(text) {
  if (typeof text !== "string" || !HEBREW.test(text)) return text;
  const t = text.trim();
  if (LABELS[t]) return LABELS[t];
  for (const [re, f] of PATTERNS) {
    const m = re.exec(t);
    if (m) {
      const out = f(m);
      return out && !HEBREW.test(out) ? out : null;
    }
  }
  return null;
}

// Fields whose Hebrew is a name of a listing: on the English page they read as what they are.
const LISTING = "AliExpress listing";
const NAME_KEYS = new Set(["title", "storeTitle"]);

// Sealed texts, signatures and proofs are copied as they are: the page recomputes their hashes in the browser.
const SEALED = new Set(["seal", "seals", "sig", "ots", "proof", "proofs", "root", "roots", "sealText", "revealed", "reveal", "anchors"]);
// Only these parts of the board carry words the engine writes for people; everything else is copied unchanged.
const WORDED = ["concepts", "globe", "pool", "site", "waves", "brain", "challenge", "fresh", "kinds", "crowd", "early"];

function walk(x, ctx) {
  if (Array.isArray(x)) {
    const out = [];
    for (const v of x) {
      const w = walk(v, ctx);
      if (w === undefined) continue;
      // An evidence row whose text has no English is left out whole.
      if (w && typeof w === "object" && !Array.isArray(w) && "text" in w && w.text === undefined) continue;
      out.push(w);
    }
    return out;
  }
  if (x && typeof x === "object") {
    const out = {};
    for (const [k, v] of Object.entries(x)) {
      if (SEALED.has(k)) { out[k] = v; continue; }
      if (typeof v === "string" && HEBREW.test(v)) {
        const en = toEnglish(v);
        if (en !== null) out[k] = en;
        else if (NAME_KEYS.has(k)) out[k] = typeof x.words === "string" && x.words && !HEBREW.test(x.words) ? x.words : LISTING;
        else out[k] = k === "text" ? undefined : "";
        continue;
      }
      out[k] = walk(v, ctx);
    }
    return out;
  }
  if (typeof x === "string" && HEBREW.test(x)) {
    const en = toEnglish(x);
    return en === null ? undefined : en;
  }
  return x;
}

/**
 * The board as the English page draws it: every Hebrew field said in English or left out. Concept names come
 * from the radar's own English names (displayName), the stage from its code, a seller's Hebrew title reads
 * "AliExpress listing" (or the store's English words when the record carries them), and the sealed board stays
 * as it was (this returns a copy).
 */
export function englishBoard(board) {
  if (!board || typeof board !== "object") return board;
  const named = (c) => {
    if (!c || typeof c !== "object") return c;
    const en = displayName(c, "en") || (typeof c.en === "string" ? c.en : null);
    const stage = STAGE_LABELS[c.stage]?.en;
    return { ...c, he: en || c.en || "", ...(stage ? { stageHe: stage } : {}), match: [], explain: c.explain ? { ...c.explain, angle: "", audience: null } : c.explain };
  };
  const b = { ...board, concepts: Array.isArray(board.concepts) ? board.concepts.map(named) : board.concepts };
  const byId = new Map((b.concepts || []).map((c) => [c.id, c.he]));
  if (b.globe && Array.isArray(b.globe.waves)) b.globe = { ...b.globe, waves: b.globe.waves.map((w) => ({ ...w, he: byId.get(w.id) || w.en || LISTING, q: w.en || byId.get(w.id) || "" })) };
  if (b.globe && Array.isArray(b.globe.countries)) b.globe = { ...b.globe, countries: b.globe.countries.map((c) => ({ ...c, he: COUNTRY_NAMES[c.id]?.[1] || c.en || c.id })) };
  const nameOf = (id) => byId.get(id) || String(id || "").replace(/^auto-/, "").replace(/-/g, " ").replace(/^./, (x) => x.toUpperCase());
  if (b.challenge && typeof b.challenge === "object") {
    const ch = (x) => (x && typeof x === "object" ? {
      ...x,
      ...(x.radar ? { radarLabel: nameOf(x.radar) } : {}),
      ...(Array.isArray(x.options) ? { options: x.options.map((o) => ({ ...o, label: nameOf(o.concept) })) } : {}),
      ...(Array.isArray(x.winners) ? { winnerLabels: x.winners.map(nameOf) } : {}),
    } : x);
    b.challenge = { ...b.challenge, open: ch(b.challenge.open), recent: Array.isArray(b.challenge.recent) ? b.challenge.recent.map(ch) : b.challenge.recent };
  }
  if (b.pick && typeof b.pick === "object") b.pick = { ...b.pick, he: byId.get(b.pick.concept) || b.pick.en || b.pick.he };
  const out = { ...b };
  for (const k of WORDED) if (k in b) out[k] = walk(b[k], {});
  return out;
}

/** The English of a source's official door (radarCore's SOURCES and NEXT_DOORS write it in Hebrew). */
export const DOOR_EN = Object.freeze({
  "API השותפים הרשמי": "The official affiliate API",
  "מודל פתוח על השרת שלנו": "An open model on our own server",
  "שירות ציבורי, לפי robots.txt": "A public service, by its robots.txt",
  "RSS ציבורי": "Public RSS",
  "הנתונים שלנו": "Our own data",
  "החישוב של הרדאר": "The radar's own computation",
  "YouTube Data API (מפתח חינמי)": "YouTube Data API (free key)",
  "רשימה ציבורית חינמית של דומיינים חדשים": "A free public list of new domains",
  "Eurostat, נתונים פתוחים רשמיים (בלי מפתח)": "Eurostat, official open data (keyless)",
  "HMRC, נתונים פתוחים רשמיים (בלי מפתח, רישיון ממשלתי פתוח)": "HMRC, official open data (keyless, Open Government Licence)",
  "Census Bureau API (מפתח חינמי של בעלת האתר)": "Census Bureau API (the owner's free key)",
  "GDELT, מאגר חדשות פתוח (בלי מפתח)": "GDELT, an open news archive (keyless)",
  "Wikimedia Pageviews API (רשמי, חינמי, לפי robots.txt)": "Wikimedia Pageviews API (official, free, by its robots.txt)",
  "חיפוש ציבורי ברשת פתוחה, לפי robots.txt": "Public search on an open network, by its robots.txt",
  "Google suggestions (לפי robots.txt) + NLLB-200, מודל תרגום פתוח על שרת הריצה": "Google suggestions (by robots.txt) + NLLB-200, an open translation model on the run's server",
  "Pinterest API (טוקן של אפליקציה)": "Pinterest API (an app token)",
  "Instagram Graph API (החשבון המחובר)": "Instagram Graph API (the connected account)",
  "Ad Library API (טוקן של בעלת האתר)": "Ad Library API (the owner's token)",
  "TikTok Shop Partner API / Research API, באישור של טיקטוק": "TikTok Shop Partner API / Research API, with TikTok's approval",
  "Product Advertising API, או ספק נתונים מורשה בתשלום (באישורך)": "Product Advertising API, or a licensed paid data provider (with the owner's approval)",
  "Reddit Data API, לשימוש מסחרי באישור של רדיט": "Reddit Data API, for commercial use with Reddit's approval",
  "אפליקציה רשמית בחנויות שמתקינות אותה": "An official app in the stores that install it",
});
/** A door said in English: the table first, then the door with its Hebrew left out. */
export function doorEn(door) {
  if (typeof door !== "string") return door;
  if (DOOR_EN[door]) return DOOR_EN[door];
  return HEBREW.test(door) ? door.replace(/\s*\([^)]*[֐-׿][^)]*\)/g, "").replace(/,?\s*[^,]*[֐-׿][^,]*/g, "").trim() : door;
}
