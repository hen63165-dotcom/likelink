// ✨ One answer in one click (the owner, 6.12: "a result, the problem and its solution, in one click, loyal,
// professional, understood by everyone"; the design "הרדאר בקליק אחד"). The magic button already measures three
// things about a checked item, each in its own box: the price against the radar's own daily record (realDeal.js
// dealVerdict), the market (hypeMeter.js: listings for its name and the buzz in Google's suggestions), and, when the
// radar follows the item, its weekly order pace. This puts them into one sentence and three lights at the top of the
// result, for a buyer or for a seller. Pure: it reads only those measurements, adds no threshold of its own, and
// says what IS (the owner's rule of 16.11): an unmeasured light says it is being measured, never a guess.
// Since 13.12 the seller's title is a decision over all three (sellDecision), never the market level alone.

const dm = (d) => (typeof d === "string" && d.length >= 10 ? `${Number(d.slice(8, 10))}.${Number(d.slice(5, 7))}` : "");
const ils = (n) => (Number.isFinite(n) ? (Math.round(n * 100) / 100).toString() : "");
const signed = (n) => `${n > 0 ? "+" : ""}${n}%`;

/** The price light, from dealVerdict's answer (null while it is read). */
export function priceLight(deal) {
  const s = deal?.state;
  if (!deal) return { id: "price", tone: "pending", label: "מחיר", text: "נבדק מול הרישום של הרדאר…" };
  if (s === "REAL_LOW" || s === "LOWER") return { id: "price", tone: "good", label: "מחיר: מתחת לרגיל", text: `₪${ils(deal.now)} מול ₪${ils(deal.usual)} שהרדאר רשם כרגיל מאז ${dm(deal.since)}` };
  if (s === "RAISED") return { id: "price", tone: "warn", label: "מחיר: הנחה אחרי העלאה", text: `ה"הנחה" מחזירה מחיר שעלה, ו־₪${ils(deal.now)} עדיין מעל ₪${ils(deal.usual)} הרגיל` };
  if (s === "HIGHER") return { id: "price", tone: "warn", label: "מחיר: מעל הרגיל", text: `₪${ils(deal.now)}, גבוה ב־${deal.vsUsual}% מהרגיל שהרדאר רשם מאז ${dm(deal.since)}` };
  if (s === "SAME") return { id: "price", tone: "fair", label: "מחיר: הרגיל", text: `₪${ils(deal.now)}, כמו המחיר שהרדאר רושם מאז ${dm(deal.since)}` };
  if (s === "DROPPED") return { id: "price", tone: "fair", label: "מחיר: ירד ונשאר", text: `מ־${dm(deal.fell)} בערך ₪${ils(deal.now)}, ${deal.steady} בקרים ברצף` };
  if (s === "SHORT") return { id: "price", tone: "pending", label: "מחיר: במעקב", text: `הרדאר רושם את המחיר כל בוקר מ־${dm(deal.since)}` };
  return { id: "price", tone: "pending", label: "מחיר: נבדק עכשיו בחנות", text: "הרישום היומי של הרדאר מתחיל מהבדיקה הזאת" };
}

/**
 * The market light, from the hype meter (null while it is measured). It says what was counted — search results
 * for the name, against the radar's own line — and never a conclusion: the number of results alone decides
 * neither "open" nor "saturated" (the owner's directive, 13.12: 1,999 against 2,000 results read as two markets).
 */
export function marketLight(hype, { role = "buy" } = {}) {
  const level = hype?.level;
  const count = Number.isFinite(hype?.listings) ? hype.listings : null;
  const n = count === null ? null : count.toLocaleString("en-US");
  const line = Number.isFinite(hype?.line) ? hype.line.toLocaleString("en-US") : "2,000";
  const counted = n ? `${n} תוצאות חיפוש לשם באליאקספרס (הקו של הרדאר: ${line})` : null;
  if (!hype) return { id: "market", tone: "pending", label: "שוק", text: "נמדד עכשיו…" };
  if (level === "MEASURING") return { id: "market", tone: "pending", label: "שוק", text: "הבדיקה הבאה תשלים את המדידה" };
  // 14.12: the short name belongs mostly to another kind of product, so its count is no reading of this item.
  if (level === "OTHER_KIND") return { id: "market", tone: "pending", label: "שוק: השם משותף לסוגי מוצר אחרים", text: `רוב התוצאות לשם ״${hype.phrase || ""}״ שייכות לקטגוריה אחרת בחנות, ולכן הספירה נשארת מחוץ לתשובה` };
  const quiet = "וחיפושי גוגל בארה״ב שקטים סביבו";
  const echo = "ובחיפושי גוגל בארה״ב מצרפים לשם שלו טיקטוק, ויראלי או אמזון (סימן עקיף)";
  if (level === "EARLY" || level === "QUIET") return { id: "market", tone: "fair", label: "שוק: מעט תוצאות לשם", text: `${counted || "מעט תוצאות חיפוש לשם"}, ${quiet}` };
  if (level === "BUZZING") return { id: "market", tone: "fair", label: "שוק: סימני באז בחיפוש", text: `${counted || "מעט תוצאות חיפוש לשם"}, ${echo}` };
  if (level === "KNOWN") return { id: "market", tone: "fair", label: "שוק: הרבה תוצאות לשם", text: `${counted || "הרבה תוצאות חיפוש לשם"}, ${quiet}` };
  if (level === "EVERYWHERE") return { id: "market", tone: "fair", label: "שוק: הרבה תוצאות וסימני באז", text: `${counted || "הרבה תוצאות חיפוש לשם"}, ${echo}` };
  return { id: "market", tone: "pending", label: "שוק", text: "נמדד עכשיו…" };
}

/** What is known of the item's own demand: BUYERS, FEW, ZERO, or null when nothing measured it. */
export function demandState(hype, weekPct) {
  if (["BUYERS", "FEW", "ZERO"].includes(hype?.demand)) return hype.demand;
  if (hype?.level === "EARLY") return "BUYERS"; // an older server answer: EARLY is given only with measured buyers
  return Number.isFinite(weekPct) ? "FOLLOWED" : null; // the radar reads its orders every morning
}
export const demandKnown = (hype, weekPct) => demandState(hype, weekPct) !== null;

/**
 * The seller's conclusion (pure). The order of the questions is the rule, and no number of its own is added:
 * the direction lines are the radar's (directionLight). The results count NEVER changes the tone, the title or
 * the basis: it is one sentence of the line, said as a count (14.12, an outside audit: 1,999 → 2,000 still
 * turned a positive answer into a warning when a search echo was present, and good into neutral otherwise).
 *   1. orders falling          → the demand weakens;
 *   2. orders rising           → the orders rise;
 *   3. demand never measured   → no conclusion (INSUFFICIENT_DATA), or the search echo said as an indirect sign;
 *   4. demand measured         → said as measured: zero is zero, few is few, and no direction means no "good".
 * `basis` says what kind of statement the title is; `missing` and `next` say what would change it.
 */
export function sellDecision({ hype, market, direction, weekPct }) {
  const many = hype?.level === "KNOWN" || hype?.level === "EVERYWHERE";
  const echo = hype?.level === "BUZZING" || hype?.level === "EVERYWHERE";
  const demand = demandState(hype, weekPct);
  const results = hype?.level === "OTHER_KIND" ? "השם הקצר של המוצר משותף לסוגי מוצר אחרים, ולכן ספירת התוצאות נשארת מחוץ לתשובה." : many ? "יש הרבה תוצאות חיפוש לשם, ולכן כדאי לבדוק מחיר ובידול מול התוצאות הראשונות." : "יש מעט תוצאות חיפוש לשם.";
  const echoed = echo ? " בגוגל בארה״ב מצרפים לשם טיקטוק, ויראלי או אמזון: סימן עקיף." : "";
  const noWeek = Number.isFinite(weekPct) ? [] : ["כיוון ההזמנות בשבוע"];
  if (market.tone === "pending" && hype?.level !== "OTHER_KIND") return { tone: "pending", basis: "INSUFFICIENT_DATA", code: "PENDING_MARKET", title: "השוק נמדד עכשיו", line: "עוד רגע: כמה תוצאות יש לשם, ומה מקלידים לידו בגוגל בארה״ב.", missing: ["מספר התוצאות לשם", "סימני החיפוש"], next: "הבדיקה הבאה תשלים את המדידה." };
  if (direction.tone === "warn") return { tone: "warn", basis: "INFERENCE", code: "FALLING", title: "הביקוש נחלש", line: `ההזמנות ירדו השבוע (${signed(weekPct)}). זה הנתון שמכריע כאן, בכל מספר תוצאות.`, missing: [], next: "כדאי לחכות לשבוע שבו ההזמנות חוזרות לעלות, או לבדוק מוצר אחר." };
  if (direction.tone === "good") return { tone: "good", basis: "INFERENCE", code: "RISING", title: "ההזמנות עולות השבוע", line: `ההזמנות עלו השבוע (${signed(weekPct)}). ${results}${echoed} מדידה של היום, והשבוע הבא יראה אם היא מחזיקה.`, missing: [], next: "כדאי לבדוק שוב בעוד כמה ימים לפני הזמנת מלאי גדול." };
  if (direction.tone === "fair") return { tone: "fair", basis: "OBSERVED_SIGNAL", code: "STABLE", title: "ההזמנות יציבות השבוע", line: `ההזמנות כמעט בלי שינוי השבוע (${signed(weekPct)}). ${results}${echoed}`, missing: [], next: "כדאי לעקוב שבוע נוסף ולראות לאן הכיוון נוטה." };
  if (demand === null && echo) return { tone: "fair", basis: "OBSERVED_SIGNAL", code: "ECHO_ONLY", title: "סימני באז בחיפוש", line: `בגוגל בארה״ב מצרפים לשם טיקטוק, ויראלי או אמזון: סימן עקיף. ${results} הביקוש עצמו עוד בדרך למדידה.`, missing: ["הזמנות של המוצר עצמו", ...noWeek], next: "בדקו קישור של המוצר עצמו, והרדאר ימדוד את ההזמנות שלו." };
  if (demand === null && hype?.level === "OTHER_KIND") return { tone: "pending", basis: "INSUFFICIENT_DATA", code: "NO_DEMAND", title: "חסר מידע להכרעה", line: results, missing: ["שם שמזהה את המוצר הזה בלבד", "הזמנות של המוצר עצמו", ...noWeek], next: "כתבו שם מדויק יותר של המוצר, והרדאר ימדוד אותו." };
  if (demand === null) return { tone: "pending", basis: "INSUFFICIENT_DATA", code: "NO_DEMAND", title: "חסר מידע להכרעה", line: "נמדד מספר התוצאות לשם, והביקוש עצמו עוד בדרך. מספר תוצאות לבדו הוא חלק מהתמונה.", missing: ["הזמנות של המוצר עצמו", ...noWeek], next: "בדקו קישור של המוצר עצמו, והרדאר ימדוד את ההזמנות שלו." };
  if (demand === "ZERO") return { tone: "fair", basis: "OBSERVED_SIGNAL", code: "ZERO", title: "אפס הזמנות ב־30 יום", line: `החנות מדווחת על אפס הזמנות למודעה הזאת ב־30 הימים האחרונים. ${results}${echoed}`, missing: noWeek, next: "מודעה חדשה מתחילה מאפס: כדאי לבדוק שוב בעוד שבוע, או לבדוק מודעה אחרת של אותו מוצר." };
  if (demand === "FEW") return { tone: "fair", basis: "OBSERVED_SIGNAL", code: "FEW", title: "מעט הזמנות למוצר", line: `החנות מדווחת על מעט הזמנות למודעה הזאת ב־30 הימים האחרונים. ${results}${echoed}`, missing: noWeek, next: "כדאי לעקוב אחרי כיוון ההזמנות לפני שמזמינים מלאי." };
  return { tone: "fair", basis: "OBSERVED_SIGNAL", code: "BUYERS", title: "יש הזמנות למוצר", line: `החנות מדווחת על הזמנות למודעה הזאת ב־30 הימים האחרונים. ${results}${echoed} הכיוון השבועי עוד בדרך למדידה.`, missing: noWeek, next: "כדאי לעקוב אחרי כיוון ההזמנות לפני הזמנת מלאי גדול." };
}

/**
 * The creator's conclusion (14.12): the same decision as the seller's, from the same measurements and in the same
 * order, with the next step said for someone who films the product. It adds no measurement and no threshold.
 */
export const CREATE_NEXT = Object.freeze({
  FALLING: "לסרטון חדש כדאי לבחור מוצר שההזמנות שלו עולות השבוע.",
  RISING: "שבוע מתאים לצלם עליו סרטון. בכיתוב כותבים רק מה שרואים במוצר, עם גילוי נאות על קישור שותפים.",
  STABLE: "אפשר לצלם, וכדאי לבדוק שוב את הכיוון בעוד שבוע.",
  ECHO_ONLY: "בדקו קישור של המוצר עצמו לפני שמצלמים, והרדאר ימדוד את ההזמנות שלו.",
  ZERO: "מודעה חדשה מתחילה מאפס: לסרטון כדאי לבחור מודעה שכבר יש לה הזמנות.",
  FEW: "כדאי לעקוב שבוע אחרי כיוון ההזמנות לפני שמשקיעים בצילום.",
  BUYERS: "יש הזמנות למודעה. כדאי לבדוק את הכיוון השבועי לפני שמשקיעים בצילום.",
});
/**
 * What the search signs mean for someone who films (14.12, an outside audit: the seller's and the creator's answers
 * read the same). The seller's line reads the results count as competition on price; the creator's reads the same
 * measurement as how much content already surrounds the name. Said only when the market was measured.
 */
export function createAngle(hype) {
  const level = hype?.level;
  if (level === "BUZZING" || level === "EVERYWHERE") return "לסרטון: בגוגל בארה״ב כבר מצרפים לשם טיקטוק, ויראלי או אמזון, סימן עקיף שכבר יש סביבו תוכן. זווית משלך תבדיל את הסרטון.";
  if (level === "EARLY" || level === "QUIET" || level === "KNOWN") return "לסרטון: החיפוש בגוגל בארה״ב סביב השם שקט, סימן עקיף שמעט תוכן נקשר אליו עד עכשיו. הביקוש עצמו נמדד בנפרד.";
  return null;
}
export function createDecision(args) {
  const d = sellDecision(args);
  if (!CREATE_NEXT[d.code]) return d;
  const angle = createAngle(args?.hype);
  // The seller's price-and-differentiation sentence belongs to the seller; the creator gets the content angle.
  const line = d.line.replace(" יש הרבה תוצאות חיפוש לשם, ולכן כדאי לבדוק מחיר ובידול מול התוצאות הראשונות.", " יש הרבה תוצאות חיפוש לשם.");
  return { ...d, line: angle ? `${line} ${angle}` : line, angle, next: CREATE_NEXT[d.code] };
}

/**
 * The importer's conclusion (18.12; the owner: "for an importer: is demand starting to grow?"): the same decision as
 * the seller's, from the same measurements in the same order, framed on the one thing an importer asks — the item's
 * own orders and their weekly direction — with a next step sized for stock bought in bulk. No measurement or line of
 * its own; a rise is a week's measurement, never a forecast.
 */
export const IMPORT_TITLE = Object.freeze({
  FALLING: "הביקוש נחלש השבוע", RISING: "הביקוש צומח השבוע", STABLE: "הביקוש יציב השבוע",
  ZERO: "אפס הזמנות ב־30 יום", FEW: "ביקוש ראשון וקטן", BUYERS: "יש ביקוש, הכיוון בדרך למדידה",
});
export const IMPORT_NEXT = Object.freeze({
  FALLING: "לפני הזמנת מלאי כדאי לחכות לשבוע שבו ההזמנות חוזרות לעלות.",
  RISING: "שבוע אחד של עלייה הוא סימן ראשון: הזמנה קטנה לבדיקה, ובדיקה חוזרת בעוד שבוע לפני כמות גדולה.",
  STABLE: "ביקוש יציב: כדאי לבדוק מחיר ובידול מול המוכרים לפני הזמנה.",
  ZERO: "מודעה חדשה מתחילה מאפס: כדאי לחכות להזמנות ראשונות לפני מלאי.",
  FEW: "ביקוש קטן: כדאי לעקוב שבוע אחרי הכיוון לפני הזמנה.",
  BUYERS: "יש הזמנות: הכיוון השבועי יגיד אם הן צומחות. הרדאר מודד אותו כל בוקר מרגע המעקב.",
});
export function importDecision(args) {
  const d = sellDecision(args);
  if (!IMPORT_TITLE[d.code]) return d;
  return { ...d, title: IMPORT_TITLE[d.code], next: IMPORT_NEXT[d.code] };
}

/** The direction light, from the item's own weekly order pace on the radar (null: the radar has not read it). */
export function directionLight(weekPct) {
  if (!Number.isFinite(weekPct)) return { id: "direction", tone: "pending", label: "כיוון", text: "נמדד ברגע שהרדאר עוקב אחרי המוצר" };
  if (weekPct >= 10) return { id: "direction", tone: "good", label: "כיוון: עולה", text: `${signed(weekPct)} בהזמנות בשבוע` };
  if (weekPct <= -5) return { id: "direction", tone: "warn", label: "כיוון: נחלש", text: `${signed(weekPct)} בהזמנות בשבוע` };
  return { id: "direction", tone: "fair", label: "כיוון: יציב", text: `${signed(weekPct)} בהזמנות בשבוע` };
}

/**
 * The one answer: { tone, title, line, lights } for a buyer ("buy"), a seller ("sell") or a creator ("create"), or null for an item the
 * check stopped (an unlisted kind: the page says so itself). verdict = the magic check's own (OK / LOOK / STOP).
 */
export function oneAnswer({ verdict = "OK", deal = null, hype = null, weekPct = null, role = "buy" } = {}) {
  if (verdict === "STOP") return null;
  // For a seller the price is a fact beside the answer, never a green or red light of its own (14.12, the audit:
  // a green price light stood beside "the demand weakens").
  const p0 = priceLight(deal);
  const maker = role === "sell" || role === "create" || role === "import";
  const price = maker && (p0.tone === "good" || p0.tone === "warn") ? { ...p0, tone: "fair" } : p0;
  const market = marketLight(hype, { role });
  const direction = directionLight(weekPct);
  const lights = maker ? [market, direction, price] : [price, market, direction];
  if (verdict === "LOOK") return { tone: "warn", title: role === "create" ? "כדאי לבדוק לפני שמפרסמים" : "כדאי לבדוק לפני שקונים", line: "בשם המוצר מופיע מותג, דמות או מפורסם. הפרטים למטה.", lights };
  if (role === "create") return { ...createDecision({ hype, market, direction, weekPct }), lights };
  if (role === "sell") return { ...sellDecision({ hype, market, direction, weekPct }), lights };
  if (role === "import") return { ...importDecision({ hype, market, direction, weekPct }), lights };
  if (price.tone === "good") return { tone: "good", title: "שווה לקנות עכשיו", line: "המחיר היום מתחת למחיר הרגיל שהרדאר רשם.", lights };
  if (price.tone === "warn") return { tone: "warn", title: "כדאי לחכות", line: "המחיר היום מעל המחיר הרגיל שהרדאר רשם.", lights };
  if (price.tone === "fair") return { tone: "fair", title: "המחיר הרגיל", line: "אפשר לקנות בנחת: זה המחיר שהרדאר רושם בדרך כלל.", lights };
  return { tone: "pending", title: "המחיר נבדק עכשיו בחנות", line: "הרדאר רושם את המחיר מכאן והלאה, כדי שבבדיקה הבאה תדעו אם הוא ירד.", lights };
}
