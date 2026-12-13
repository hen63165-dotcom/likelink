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
  const quiet = "וחיפושי גוגל בארה״ב שקטים סביבו";
  const echo = "ובחיפושי גוגל בארה״ב מצרפים לשם שלו טיקטוק, ויראלי או אמזון (סימן עקיף)";
  if (level === "EARLY" || level === "QUIET") return { id: "market", tone: "fair", label: "שוק: מעט תוצאות לשם", text: `${counted || "מעט תוצאות חיפוש לשם"}, ${quiet}` };
  if (level === "BUZZING") return { id: "market", tone: "fair", label: "שוק: סימני באז בחיפוש", text: `${counted || "מעט תוצאות חיפוש לשם"}, ${echo}` };
  if (level === "KNOWN") return { id: "market", tone: "fair", label: "שוק: הרבה תוצאות לשם", text: `${counted || "הרבה תוצאות חיפוש לשם"}, ${quiet}` };
  if (level === "EVERYWHERE") return { id: "market", tone: role === "sell" ? "warn" : "fair", label: "שוק: הרבה תוצאות וסימני באז", text: `${counted || "הרבה תוצאות חיפוש לשם"}, ${echo}` };
  return { id: "market", tone: "pending", label: "שוק", text: "נמדד עכשיו…" };
}

/** Whether the item's own demand was measured: the hype meter's `demand`, a level that implies it, or a pace the radar read. */
export function demandKnown(hype, weekPct) {
  if (Number.isFinite(weekPct)) return true;
  if (hype?.demand === "BUYERS" || hype?.demand === "FEW") return true;
  return hype?.level === "EARLY"; // an older server answer: EARLY is given only with measured buyers
}

/**
 * The seller's conclusion (pure). The order of the questions is the rule, and no number of its own is added:
 * the direction lines are the radar's (directionLight), the results line is the hype meter's.
 *   1. orders falling            → the demand weakens, whatever the results count says;
 *   2. demand never measured     → no conclusion (INSUFFICIENT_DATA), whatever the results count says;
 *   3. two crowd signs together  → a crowded market (many results AND a search echo);
 *   4. orders rising             → an opportunity under the line, CONFLICTING_EVIDENCE over it;
 *   5. otherwise                 → what was measured, said as measured.
 * `basis` says what kind of statement the title is; `missing` and `next` say what would change it.
 */
export function sellDecision({ hype, market, direction, weekPct }) {
  const many = hype?.level === "KNOWN" || hype?.level === "EVERYWHERE";
  const known = demandKnown(hype, weekPct);
  if (market.tone === "pending") return { tone: "pending", basis: "INSUFFICIENT_DATA", title: "השוק נמדד עכשיו", line: "עוד רגע: כמה תוצאות יש לשם, ומה מקלידים לידו בגוגל בארה״ב.", missing: ["מספר התוצאות לשם", "סימני החיפוש"], next: "הבדיקה הבאה תשלים את המדידה." };
  if (direction.tone === "warn") return { tone: "warn", basis: "INFERENCE", title: "הביקוש נחלש", line: `ההזמנות ירדו השבוע (${signed(weekPct)}). זה הנתון שמכריע כאן, בכל מספר תוצאות.`, missing: [], next: "כדאי לחכות לשבוע שבו ההזמנות חוזרות לעלות, או לבדוק מוצר אחר." };
  if (!known) return { tone: "pending", basis: "INSUFFICIENT_DATA", title: "חסר מידע להכרעה", line: "נמדד מספר התוצאות לשם, והביקוש עצמו עוד בדרך. מספר תוצאות לבדו הוא חלק מהתמונה.", missing: ["הזמנות של המוצר עצמו", "כיוון ההזמנות בשבוע"], next: "בדקו קישור של המוצר עצמו, והרדאר ימדוד את ההזמנות שלו." };
  if (hype?.level === "EVERYWHERE") return { tone: "warn", basis: "INFERENCE", title: "שני סימנים לשוק צפוף", line: "הרבה תוצאות לשם, וגם סימני באז בחיפוש. שני סימנים יחד, וכל אחד מהם נמדד בנפרד.", missing: [], next: "כדאי לבדוק במה המוצר שלכם שונה לפני שמזמינים מלאי." };
  if (direction.tone === "good" && many) return { tone: "fair", basis: "CONFLICTING_EVIDENCE", title: "סימנים סותרים", line: `ההזמנות עולות השבוע (${signed(weekPct)}), ויש הרבה תוצאות לשם. הביקוש גדל, וגם התחרות על השם.`, missing: [], next: "כדאי לבדוק מחיר, בידול ומשלוח מול התוצאות הראשונות." };
  if (direction.tone === "good") return { tone: "good", basis: "INFERENCE", title: "ההזמנות עולות ומעט תוצאות לשם", line: `ההזמנות עלו השבוע (${signed(weekPct)}), ומעט תוצאות חיפוש לשם. מדידה של היום, והשבוע הבא יראה אם היא מחזיקה.`, missing: [], next: "כדאי לבדוק שוב בעוד כמה ימים לפני הזמנת מלאי גדול." };
  if (hype?.level === "BUZZING") return { tone: "fair", basis: "OBSERVED_SIGNAL", title: "סימני באז בחיפוש", line: "מעט תוצאות לשם, ובגוגל בארה״ב כבר מצרפים אליו טיקטוק, ויראלי או אמזון: סימן עקיף.", missing: Number.isFinite(weekPct) ? [] : ["כיוון ההזמנות בשבוע"], next: "כדאי לעקוב כמה ימים ולראות אם ההזמנות עולות." };
  if (many) return { tone: "fair", basis: "OBSERVED_SIGNAL", title: "נמדד ביקוש, והרבה תוצאות לשם", line: "יש הזמנות למוצר, ויש הרבה תוצאות חיפוש לשם. התחרות על השם גבוהה, והביקוש קיים.", missing: Number.isFinite(weekPct) ? [] : ["כיוון ההזמנות בשבוע"], next: "כדאי לבדוק מחיר ובידול מול התוצאות הראשונות." };
  return { tone: "good", basis: "OBSERVED_SIGNAL", title: "נמדד ביקוש, ומעט תוצאות לשם", line: "יש הזמנות למוצר, מעט תוצאות חיפוש לשם, וחיפושי גוגל בארה״ב שקטים סביבו.", missing: Number.isFinite(weekPct) ? [] : ["כיוון ההזמנות בשבוע"], next: "כדאי לעקוב אחרי כיוון ההזמנות לפני הזמנת מלאי גדול." };
}

/** The direction light, from the item's own weekly order pace on the radar (null: the radar has not read it). */
export function directionLight(weekPct) {
  if (!Number.isFinite(weekPct)) return { id: "direction", tone: "pending", label: "כיוון", text: "נמדד ברגע שהרדאר עוקב אחרי המוצר" };
  if (weekPct >= 10) return { id: "direction", tone: "good", label: "כיוון: עולה", text: `${signed(weekPct)} בהזמנות בשבוע` };
  if (weekPct <= -5) return { id: "direction", tone: "warn", label: "כיוון: נחלש", text: `${signed(weekPct)} בהזמנות בשבוע` };
  return { id: "direction", tone: "fair", label: "כיוון: יציב", text: `${signed(weekPct)} בהזמנות בשבוע` };
}

/**
 * The one answer: { tone, title, line, lights } for a buyer ("buy") or a seller ("sell"), or null for an item the
 * check stopped (an unlisted kind: the page says so itself). verdict = the magic check's own (OK / LOOK / STOP).
 */
export function oneAnswer({ verdict = "OK", deal = null, hype = null, weekPct = null, role = "buy" } = {}) {
  if (verdict === "STOP") return null;
  const price = priceLight(deal);
  const market = marketLight(hype, { role });
  const direction = directionLight(weekPct);
  const lights = role === "sell" ? [market, direction, price] : [price, market, direction];
  if (verdict === "LOOK") return { tone: "warn", title: "כדאי לבדוק לפני שקונים", line: "בשם המוצר מופיע מותג, דמות או מפורסם. הפרטים למטה.", lights };
  if (role === "sell") return { ...sellDecision({ hype, market, direction, weekPct }), lights };
  if (price.tone === "good") return { tone: "good", title: "שווה לקנות עכשיו", line: "המחיר היום מתחת למחיר הרגיל שהרדאר רשם.", lights };
  if (price.tone === "warn") return { tone: "warn", title: "כדאי לחכות", line: "המחיר היום מעל המחיר הרגיל שהרדאר רשם.", lights };
  if (price.tone === "fair") return { tone: "fair", title: "המחיר הרגיל", line: "אפשר לקנות בנחת: זה המחיר שהרדאר רושם בדרך כלל.", lights };
  return { tone: "pending", title: "המחיר נבדק עכשיו בחנות", line: "הרדאר רושם את המחיר מכאן והלאה, כדי שבבדיקה הבאה תדעו אם הוא ירד.", lights };
}
