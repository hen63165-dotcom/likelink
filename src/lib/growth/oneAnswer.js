// ✨ One answer in one click (the owner, 6.12: "a result, the problem and its solution, in one click, loyal,
// professional, understood by everyone"; the design "הרדאר בקליק אחד"). The magic button already measures three
// things about a checked item, each in its own box: the price against the radar's own daily record (realDeal.js
// dealVerdict), the market (hypeMeter.js: listings for its name and the buzz in Google's suggestions), and, when the
// radar follows the item, its weekly order pace. This puts them into one sentence and three lights at the top of the
// result, for a buyer or for a seller. Pure: it reads only those measurements, adds no threshold of its own, and
// says what IS (the owner's rule of 16.11): an unmeasured light says it is being measured, never a guess.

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

/** The market light, from the hype meter (null while it is measured). */
export function marketLight(hype, { role = "buy" } = {}) {
  const level = hype?.level;
  const n = Number.isFinite(hype?.listings) ? hype.listings.toLocaleString("en-US") : null;
  const many = n ? `${n} מודעות דומות` : "הרבה מוכרים";
  if (!hype) return { id: "market", tone: "pending", label: "שוק", text: "נמדד עכשיו…" };
  if (level === "MEASURING") return { id: "market", tone: "pending", label: "שוק", text: "הבדיקה הבאה תשלים את המדידה" };
  if (level === "EARLY" || level === "QUIET") return { id: "market", tone: "good", label: "שוק: פתוח", text: `${n ? `${n} מודעות דומות` : "מעט מוכרים"}, וחיפושי גוגל בארה״ב שקטים סביבו` };
  if (level === "BUZZING") return { id: "market", tone: "good", label: "שוק: סימני באז בחיפוש", text: "בחיפושי גוגל בארה״ב מצרפים לשם שלו טיקטוק, ויראלי או אמזון (סימן עקיף), ועדיין מעט מוכרים יחסית" };
  if (level === "KNOWN") return { id: "market", tone: role === "sell" ? "warn" : "fair", label: "שוק: רווי", text: `${many}, וחיפושי גוגל בארה״ב שקטים סביבו` };
  if (level === "EVERYWHERE") return { id: "market", tone: role === "sell" ? "warn" : "fair", label: "שוק: הרבה מוכרים וסימני באז", text: `${many}, ובחיפושי גוגל בארה״ב מצרפים לשם שלו טיקטוק, ויראלי או אמזון (סימן עקיף)` };
  return { id: "market", tone: "pending", label: "שוק", text: "נמדד עכשיו…" };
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
  if (role === "sell") {
    if (market.tone === "pending") return { tone: "pending", title: "השוק נמדד עכשיו", line: "עוד רגע: כמה מוכרים יש, ומה מקלידים ליד השם בגוגל בארה״ב.", lights };
    if (market.tone === "warn") return { tone: "warn", title: "השוק רווי", line: "הרבה מוכרים כבר מוכרים אותו. כדאי לחפש מוצר בשוק פתוח יותר.", lights };
    if (direction.tone === "good") return { tone: "good", title: "הזדמנות: השוק פתוח והמוצר עולה", line: "מעט מוכרים, וההזמנות עולות השבוע.", lights };
    if (hype?.level === "BUZZING") return { tone: "good", title: "סימני באז בחיפוש", line: "מעט מוכרים עכשיו, ובגוגל בארה״ב כבר מצרפים לשם טיקטוק, ויראלי או אמזון: סימן עקיף.", lights };
    return { tone: "good", title: "השוק פתוח", line: "מעט מוכרים, וחיפושי גוגל בארה״ב שקטים סביבו.", lights };
  }
  if (price.tone === "good") return { tone: "good", title: "שווה לקנות עכשיו", line: "המחיר היום מתחת למחיר הרגיל שהרדאר רשם.", lights };
  if (price.tone === "warn") return { tone: "warn", title: "כדאי לחכות", line: "המחיר היום מעל המחיר הרגיל שהרדאר רשם.", lights };
  if (price.tone === "fair") return { tone: "fair", title: "המחיר הרגיל", line: "אפשר לקנות בנחת: זה המחיר שהרדאר רושם בדרך כלל.", lights };
  return { tone: "pending", title: "המחיר נבדק עכשיו בחנות", line: "הרדאר רושם את המחיר מכאן והלאה, כדי שבבדיקה הבאה תדעו אם הוא ירד.", lights };
}
