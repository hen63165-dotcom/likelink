// A replay of choices available at seal time. Never use grades, availability
// of later readings, or tomorrow's shortlist to choose a replacement.
const side = (rows, key) => rows.filter(r => r.side === key && r.item);
export function chooseSwap(previousRank, rank, council) {
  const seen = new Set(previousRank.map(r => r.item));
  const current = new Set(rank.map(r => r.item));
  const out = rank.findLast(r => seen.has(r.item));
  const incoming = council.find(r => r.early === true && !current.has(r.item) && !seen.has(r.item));
  return out && incoming ? rank.map(r => r === out ? incoming : r) : rank.slice();
}

function summarize(rows, h) {
  const hit = r => r.store[h].grade === "HIT";
  const hits = rows.filter(hit);
  const first = new Map();
  for (const r of rows) if (!first.has(r.item)) first.set(r.item, r);
  return {
    picks: rows.length, hits: hits.length,
    unread: rows.filter(r => r.store[h].grade === "UNREAD").length,
    earlyHits: hits.filter(r => r.early === true).length,
    distinct: first.size, firstHits: [...first.values()].filter(hit).length,
    winners: new Set(hits.map(r => r.item)).size,
    saturated: hits.filter(r => r.market === "SATURATED").length,
  };
}

export function repeatTrial(sheets, h) {
  let previous = [], last = "", pending = 0, swaps = 0, gains = 0, losses = 0, days = 0;
  const a = [], b = [], c = [];
  const opened = sheets.filter(s => s.opened === true && Array.isArray(s.rows))
    .sort((x, y) => x.d.localeCompare(y.d));
  // Check against every opened rank list, including days before radar started.
  const firstRank = new Map(), firstEarlyHit = new Map();
  for (const { d, rows } of opened) {
    for (const r of side(rows, "rank")) if (!firstRank.has(r.item)) firstRank.set(r.item, d);
    const rank = side(rows, "rank");
    const radar = side(rows, "radar");
    const yesterday = Date.parse(d) - Date.parse(last) === 86400000;
    const trial = chooseSwap(yesterday ? previous : [], rank, side(rows, "council"));
    // Even if its grades are pending, today's list was known by tomorrow.
    previous = rank;
    last = d;
    if (!radar.length || rank.length !== 5 || new Set(rank.map(r => r.item)).size !== 5) continue;
    if ([...rank, ...trial, ...radar].some(r => !["HIT","MISS","UNREAD"].includes(r.store?.[h]?.grade))) {
      pending++;
      continue;
    }
    days++;
    for (const r of radar) {
      if (r.early === true && r.store[h].grade === "HIT" && !firstEarlyHit.has(r.item)) firstEarlyHit.set(r.item, d);
    }
    a.push(...rank);
    b.push(...trial);
    c.push(...radar);
    const index = trial.findIndex((r, i) => r !== rank[i]);
    if (index >= 0) {
      swaps++;
      const before = rank[index].store[h].grade;
      const after = trial[index].store[h].grade;
      if (before === "MISS" && after === "HIT") gains++;
      if (before === "HIT" && after === "MISS") losses++;
    }
  }
  const timing = { earlier: 0, same: 0, later: 0, absent: 0 };
  for (const [item, date] of firstEarlyHit) {
    const ranked = firstRank.get(item);
    if (!ranked) timing.absent++;
    else if (date < ranked) timing.earlier++;
    else if (date === ranked) timing.same++;
    else timing.later++;
  }
  return { days, pending, swaps, gains, losses, timing, rank: summarize(a,h), trial: summarize(b,h), radar: summarize(c,h) };
}

export function trialHtml(sheets) {
  const ratio = (x,y) => `<bdi dir="ltr">${x}/${y}</bdi>`;
  const row = (label,s) => `<tr><th scope="row">${label}</th><td>${ratio(s.hits,s.picks)}</td><td>${ratio(s.firstHits,s.distinct)}</td><td>${s.winners}</td><td>${s.earlyHits}</td><td>${s.unread}</td></tr>`;
  const cards = [3,7,14].map(h => {
    const s = repeatTrial(sheets,h);
    if (!s.days) return "";
    return `<section class="c"><h3>${h} ימים · ${s.days} בקרים בהשוואה · ${s.pending} בהמתנה</h3>
<table><thead><tr><th>שיטה</th><th>פגיעות מתוך בחירות</th><th>פגיעות בהופעה הראשונה מתוך מוצרים שונים</th><th>מוצרים שונים שפגעו לפחות פעם</th><th>פגיעות מוקדמות</th><th>מדידות חסרות</th></tr></thead><tbody>
${row("דירוג פשוט",s.rank)}${row("החלפה ניסיונית",s.trial)}${row("רדאר מוקדם",s.radar)}</tbody></table>
<p>מוצרים מוקדמים שהצליחו ברדאר לפי יום הבחירה המוצלחת הראשונה בהשוואה להופעה הראשונה בדירוג הפשוט בכל הגיליונות שנפתחו</p>
<ul><li>הרדאר הקדים את הדירוג ב־${s.timing.earlier} מוצרים</li><li>באותו יום · ${s.timing.same}</li><li>הדירוג הקדים את הרדאר · ${s.timing.later}</li><li>טרם הופיעו בדירוג בגיליונות שנפתחו · ${s.timing.absent}</li></ul>
<p>מתוך ${s.swaps} החלפות, ${s.gains} הפכו פספוס לפגיעה ו־${s.losses} הפכו פגיעה לפספוס.</p>
<p class="sm">בדירוג הפשוט, ${s.rank.saturated} מתוך ${s.rank.hits} פגיעות סווגו מראש כשוק רווי.</p></section>`;
  }).join("");
  return cards ? `<h2>כמה מוצרים שונים הצליחו?</h2>
<p>ניסוי בדיעבד בגיליונות שנפתחו. שומרים על חמשת המקומות בדירוג הפשוט. אם יש בחירות שחזרו מאתמול, מחליפים את האחרונה שבהן במוצר המוקדם הראשון ממועצת העדשות שמחוץ לדירוג של היום ושל אתמול. כשחסר מועמד מתאים שומרים את הרשימה המקורית.</p>
<p class="sm">לכל טווח נספרים בקרים עם חמישה מוצרים בדירוג ובחירה אחת לפחות ברדאר, אחרי סיום ההמתנה לציונים בשלוש הרשימות. מדידה חסרה נשארת במכנה. הופעה ראשונה נמדדת לכל שיטה בבקרים שנכללו, לפי מזהה פריט בחנות. מספר הבחירות ברדאר משתנה. התוצאות מתארות את העבר בלבד והציון הרשמי נשמר בנפרד.</p>${cards}` : "";
}
