// 🏷️ The morning's sale report (pure): the radar's own honest tally of one day (realDeal.js honestTally, published
// in /radar/prices/index.json by scripts/catalog/price-ledger.mjs) said in plain Hebrew, for the sale pages (/12-12,
// /11-11, /black-friday) and the post before every sale. Only what the record holds: a missing or empty tally says
// nothing. A "sale" is the radar's own definition: today's price at least 13% under its high of the last 14 days.
const dm = (d) => (/^\d{4}-\d{2}-\d{2}$/.test(String(d || "")) ? `${Number(d.slice(8, 10))}.${Number(d.slice(5, 7))}` : "");
const n = (x) => Number(x || 0).toLocaleString("en-US");
const pct = (a, b) => (b > 0 ? Math.round((a / b) * 100) : 0);

/** The report's facts, or null when the index carries no tally with sales. */
export function saleReport(index) {
  const t = index?.tally;
  if (!t || !(t.sales > 0) || !dm(t.d)) return null;
  const real = Number(t.real || 0), raised = Number(t.raised || 0), dropped = Number(t.dropped || 0);
  const other = Math.max(0, t.sales - real - raised - dropped);
  return {
    day: t.d, sales: t.sales, real, raised, dropped, other,
    realPct: pct(real, t.sales), raisedPct: pct(raised, t.sales),
    items: Number(index.items || 0), since: index.first || null, days: Number(index.days || 0),
    // How many items the radar read that very morning (the day's sealed price text), apart from all ever recorded.
    today: Number(index.seals?.[t.d]?.n || 0),
  };
}

/** The report in Hebrew lines (pure; empty without a report). */
export function saleReportLines(r) {
  if (!r) return [];
  const lines = [
    `בבוקר ${dm(r.day)} הרדאר מצא ${n(r.sales)} מוצרים שהמחיר שלהם נראה כמו מבצע: לפחות 13% מתחת למחיר הגבוה שלהם בשבועיים האחרונים.`,
    `✅ ${n(r.real)} מהם (${r.realPct}%) מבצע אמיתי: המחיר מתחת למחיר הרגיל שהרדאר רשם.`,
    `⚠️ ${n(r.raised)} מהם (${r.raisedPct}%) מבצע מזויף: המחיר עלה קודם, וה"הנחה" רק מחזירה אותו למה שהיה.`,
  ];
  if (r.dropped) lines.push(`↘️ ${n(r.dropped)} ירדו כבר לפני כמה ימים ונשארו במחיר הזה.`);
  if (r.today || r.items) {
    const parts = [];
    if (r.today) parts.push(`באותו בוקר הרדאר רשם את המחיר של ${n(r.today)} מוצרים`);
    if (r.items) parts.push(`${r.today ? "ובסך הכול " : ""}נרשמו ${n(r.items)} מוצרים${r.since ? ` מאז ${dm(r.since)}` : ""}`);
    lines.push(`${parts.join(", ")}. רישום המחירים חתום בביטקוין, וכל אחד יכול לבדוק אותו.`);
  }
  return lines;
}

/** One short text for the channel the morning before a sale (pure; the owner approves every post). */
export function saleReportPost(r, seasonName = "") {
  if (!r) return "";
  const head = seasonName ? `🏷️ לפני ${seasonName}: מה הרדאר מצא הבוקר` : "🏷️ מה הרדאר מצא הבוקר במבצעים";
  return [head, "", ...saleReportLines(r), "", "בודקים מוצר לפני שקונים: כפתור הקסם באתר של LikeLink."].join("\n");
}

/**
 * The home's first screen in one look (pure; null without a report): the problem as the radar measured it this
 * morning, in a number anyone reads at once, and where to check one's own product. Only the record's numbers.
 */
export function saleTruthHero(r) {
  if (!r || !(r.raised > 0)) return null;
  return {
    big: `${n(r.raised)} מתוך ${n(r.sales)}`,
    line: `"מבצעים" באליאקספרס שהרדאר בדק בבוקר ${dm(r.day)} רק החזירו מחיר שעלה קודם.`,
    real: `${n(r.real)} היו מבצע אמיתי.`,
    proof: `${r.today ? `נרשם הבוקר: ${n(r.today)} מוצרים · ` : ""}רישום המחירים חתום בביטקוין`,
  };
}
