// PG1. Exploratory parameters informed by Miss Lab and the Dec 9-18 receipts.
// Only seal-time fields are accepted by the selector. No refit on the next
// 30 mornings. Horizon 3 is primary, 7 is a separate doubling diagnostic.
const START = "2026-12-26", END = "2027-01-24";
const dayMs = 86400000;
const valid = p => p.item && Number.isFinite(p.base) && p.base > 0;

export function guardFive(yesterday, today) {
  const prior = new Map(yesterday.filter(valid).map(p => [p.item,p.base]));
  const rank = today.filter(p => p.side === "rank" && valid(p));
  const ids = new Set(rank.map(p => p.item));
  if (rank.length !== 5 || ids.size !== 5) return null;
  const falling = p => prior.has(p.item) && p.base < prior.get(p.item);
  // Protect a large mover if its most recent step already clears a
  // third of the 3-day target. Never require the market to be quiet.
  const step = p => prior.has(p.item) ? p.base / prior.get(p.item) - 1 : 0;
  const risk = p => falling(p) ? 2 : Number(p.base >= 300 && (!prior.has(p.item) || 30 * p.base < 31 * prior.get(p.item)));
  const out = rank.reduce((a,b) => risk(b) >= risk(a) ? b : a);
  const candidates = today.filter(p => ["gated","council","radar"].includes(p.side) &&
    valid(p) && !ids.has(p.item) && p.base < 300 && !falling(p));
  // Prefer corroborated momentum, break ties by the fast list then seal order.
  const incoming = candidates.sort((a,b) => step(b) - step(a) ||
    Number(b.side === "gated") - Number(a.side === "gated"))[0];
  return { rank, picks: rank.map(p => p === out && risk(out) && incoming ? incoming : p) };
}

export function guardReport(sheets, h, forward) {
  const result = { days:0, pending:0, skipped:0, swaps:0, gains:0, losses:0,
    hits:0, baseline:0, unread:0, rankUnread:0 };
  const days = sheets.filter(s => s.opened === true && Array.isArray(s.rows))
    .sort((a,b) => a.d.localeCompare(b.d));
  let previous;
  for (const sheet of days) {
    const prev = previous;
    previous = sheet;
    if (forward ? sheet.d < START || sheet.d > END : sheet.d >= START) continue;
    // A missing previous sheet is not evidence that every item is new.
    if (!prev || Date.parse(sheet.d) - Date.parse(prev.d) !== dayMs) {
      result.skipped++;
      continue;
    }
    const lists = guardFive(prev.rows,sheet.rows);
    if (!lists) { result.skipped++; continue; }
    const { rank,picks } = lists;
    const grade = p => p.store?.[h]?.grade;
    if ([...rank,...picks].some(p => !["HIT","MISS","UNREAD"].includes(grade(p)))) {
      result.pending++;
      continue;
    }
    const count = (list, g) => list.filter(p => grade(p) === g).length;
    result.days++;
    result.unread += count(picks,"UNREAD");
    result.rankUnread += count(rank,"UNREAD");
    const a = count(picks,"HIT"), b = count(rank,"HIT");
    result.hits += a;
    result.baseline += b;
    if (picks.some((p,i) => p !== rank[i])) result.swaps++;
    if (a > b) result.gains++;
    if (a < b) result.losses++;
  }
  return result;
}

export function guardHtml(sheets) {
  if (!sheets.some(s => s.opened === true && s.rows?.some(p => p.side === "rank"))) return "";
  const rows = [true,false].flatMap(forward => [3,7].map(h => {
    const r = guardReport(sheets,h,forward);
    const score = x => r.days ? `<bdi dir="ltr">${x}/${5*r.days}</bdi>` : "ממתינים";
    return `<tr><th scope="row">${forward ? "מבחן המשך" : "בדיעבד"} · ${h} ימים</th><td>${r.days}</td><td>${score(r.hits)}</td><td>${score(r.baseline)}</td><td>${r.swaps}</td><td>${r.gains}</td><td>${r.losses}</td><td>${r.unread} מול ${r.rankUnread}</td><td>${r.pending}</td><td>${r.skipped}</td></tr>`;
  })).join("");
  return `<section class="c"><h2>האם אפשר לזהות האטה בזמן?</h2>
<p>ניסוי PG1 שומר לפחות ארבע מחמש הבחירות של הדירוג הפשוט. המדד הראשי הוא עלייה של 10% בשלושה ימים. הכפלה בשבוע נבדקת בנפרד. הכלל פותח אחרי עיון בנתוני העבר. מבחן ההמשך מיועד לבקרים מ־26.12.2026 עד 24.1.2027. כל בחירה משוחזרת מהגיליונות המקוריים אחרי פתיחתם. לניסוי עצמו חישוב נפרד מהתחרות הרשמית.</p>
<table><thead><tr><th>תקופה</th><th>בקרים</th><th>פגיעות PG1</th><th>דירוג פשוט</th><th>החלפות</th><th>בקרים עם שיפור</th><th>בקרים עם ירידה</th><th>חסרות בניסוי מול הדירוג</th><th>ממתינים</th><th>דולגו</th></tr></thead><tbody>${rows}</tbody></table>
<details><summary>איך נבחרת ההחלפה?</summary><p>קודם מחפשים ירידה במונה ההזמנות מאתמול. בעדיפות שנייה בודקים מוצרים עם 300 הזמנות ומעלה שעלו בפחות מ־3⅓ אחוזים ביום או שחסרה להם קריאה מאתמול. בשוויון נבחר האחרון בדירוג. מחליפים עד מוצר אחד במועמד מחוץ לחמישייה עם פחות מ־300 הזמנות מהדירוג המסונן, מהמועצה או מהרדאר. נותנים עדיפות לעלייה היומית הגבוהה ביותר, אחריה לדירוג המסונן ואז לסדר החתימה. שינוי חסר מקבל אפס ומוצר בירידה נשאר בחוץ. כשחסר מחליף החמישייה נשמרת.</p><p>משווים רק גיליונות פתוחים עם גיליון מהיום הקודם וחמישייה מלאה. ממתינים לכל הציונים. מדידה חסרה בסיום נשארת במכנה. הנתונים מתייחסים לגיליונות הזמינים כרגע וכוללים בחירות חוזרות.</p></details></section>`;
}
