import { CANONICAL_ORIGIN } from "../../src/lib/siteHosts.js";
import { guardHtml } from "./paceGuard.js";
import { trialHtml } from "./repeatTrial.js";
// 🧾 The early receipts (the owner, 12.12: "כן תבנה את הדף ותמזג"; before it the hunter's race was look only).
//
// The early race (race.js) seals every morning's sheet before any outcome: its SHA-256 is printed in the public run
// log that morning and sent to the Bitcoin calendars. This file makes the public record of that race:
//   - a sheet is OPENED 7 days after its morning (its first ruled grading day): its exact sealed text is published,
//     so anyone recomputes the SHA-256 that stood in the log a week earlier, and every pick of every side is shown
//     with its base, whether it was early at the seal, and its grades as they come — misses included;
//   - a sheet younger than that shows only its fingerprint, its counts and the day it opens (never a pick);
//   - the totals count sealed sheets only (a sheet written before the fingerprints is a practice record), and a
//     lead is said only where the race's own rule, written before the first sheet, says it.
// Nothing here changes a pick, a grade, a rule or the sealed text. Pure: no network, no file.
import { RACE, SIDES, gradeOf, israelGradeOf, raceSheetText, raceTables, worldGradeOf, worldTables } from "./race.js";
import { identityRefusalStrict } from "../../src/lib/growth/storeGate.js";

export const RECEIPTS = Object.freeze({ v: 1, kind: "likelink-early-receipts/1", revealDays: 7 });
export const EARLY_HOME = CANONICAL_ORIGIN;

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const addDays = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const sealed = (s) => s && DAY.test(String(s.d)) && /^[0-9a-f]{64}$/.test(String(s.sha || ""));
// A pick's two-word name is shown only when the store's identity check passes it (a brand or a maker stays a number).
const shownName = (key) => { const k = String(key || "").trim().slice(0, 60); return k && !identityRefusalStrict(k) ? k : null; };

function rowOf(p, d, today, race) {
  const g = {}, w = {};
  for (const h of race.horizons) if (p.id) g[h] = { grade: gradeOf(p, d, h, today, { race }), ...(Number.isFinite(p.at?.[h]?.orders) ? { orders: p.at[h].orders, read: p.at[h].d } : {}) };
  for (const h of race.worldHorizons) {
    const wg = worldGradeOf(p, d, h, today, { race });
    if (wg !== "NOT_EARLY") w[h] = { grade: wg, ...(Number.isFinite(p.w?.[h]?.searched) ? { countries: p.w[h].searched } : {}), israel: israelGradeOf(p, d, h, today, { race }) };
  }
  return {
    side: p.side,
    ...(p.id ? { item: String(p.id) } : {}),
    name: shownName(p.key),
    base: Number.isFinite(p.base) ? p.base : null,
    early: p.early === true ? true : p.early === false ? false : null,
    market: String(p.market || "NOT_CHECKED"),
    similar: Number.isFinite(p.similar) ? p.similar : null,
    world: String(p.world || ""),
    store: g,
    worldAfter: w,
  };
}

/** The public record of the race: sealed sheets only; a sheet's picks only from its opening day. */
export function receiptsOf(book = {}, today, { race = RACE, reveal = RECEIPTS.revealDays } = {}) {
  const all = (book.sheets || []).filter(sealed).sort((a, b) => (a.d < b.d ? -1 : 1));
  const only = { ...book, sheets: all };
  const store = raceTables(only, today, { race });
  const world = worldTables(only, today, { race });
  const totals = race.horizons.map((h) => {
    const t = store[h];
    return { h, line: t.line, ruled: t.ruled, mornings: t.mornings, sides: t.side,
      leads: { radar: t.leads === true, gated: t.gated?.leads === true, council: t.council?.leads === true, creators: t.creators?.leads === true } };
  });
  const worldTotals = race.worldHorizons.map((h) => {
    const t = world[h];
    return { h, line: t.line, mornings: t.mornings, sides: t.side, leads: Object.fromEntries(Object.entries(t.against).map(([k, v]) => [k, v.leads === true])) };
  });
  const sheets = all.map((s) => {
    const opens = addDays(s.d, reveal);
    const open = today >= opens;
    const picks = s.picks || [];
    return {
      d: s.d, sha256: s.sha, bitcoinCalendars: Array.isArray(s.ots) ? s.ots.length : 0,
      picks: picks.length, early: picks.filter((p) => p.early === true).length,
      opens, opened: open,
      ...(open ? { text: raceSheetText(s), rows: picks.map((p) => rowOf(p, s.d, today, race)) } : {}),
    };
  });
  return {
    v: RECEIPTS.v, kind: RECEIPTS.kind, generatedAt: today,
    since: all[0]?.d || null,
    rule: { revealDays: reveal, storeLines: { ...race.line }, ruled: [...race.ruled], worldHorizons: [...race.worldHorizons], worldLine: race.worldLine, sides: [...SIDES] },
    totals, world: worldTotals, sheets,
  };
}

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const dm = (d) => (DAY.test(String(d)) ? `${Number(d.slice(8))}.${Number(d.slice(5, 7))}` : "—");
const SIDE_HE = Object.freeze({
  radar: "דרך הראדאר: חדש, שוק פתוח, עולם שקט",
  gated: "הדירוג המהיר, רק מה שעוד שקט",
  council: "מועצת העדשות",
  creators: "מה שיוצרים הראו",
  doors: "מקורות מחוץ לחנות",
  rank: "הדירוג הפשוט (מה שעולה הכי מהר עכשיו)",
  chance: "בחירה אקראית",
});
const GRADE_HE = Object.freeze({ HIT: "פגע", MISS: "פספס", OPEN: "ממתין", UNREAD: "נשאר בחוץ", REACHED: "הגיע לעולם", QUIET: "עוד שקט", ARRIVED: "הגיע לישראל", NOT_BEFORE_ISRAEL: "כבר היה בישראל" });
const ORDER = ["radar", "gated", "council", "creators", "doors", "rank", "chance"];

const storeUrl = id => `https://www.aliexpress.com/item/${id}.html`;
const canCheck = id => typeof id === "string" && /^\d{6,20}$/.test(id);
const checkUrl = id => `/magic?u=${encodeURIComponent(storeUrl(id))}`;

// Show the entire latest opened radar list in sealed order, even when every call missed.
function recentChecks(sheets) {
  const latest = sheets.filter(s => s.opened === true && DAY.test(s.d) && s.rows?.some(p => p.side === "radar" && canCheck(p.item)))
    .sort((a,b) => b.d.localeCompare(a.d))[0];
  if (!latest) return "";
  const cards = latest.rows.filter(p => p.side === "radar" && canCheck(p.item)).map(p => {
    const result = p.store?.[3];
    const label = GRADE_HE[result?.grade] || GRADE_HE.OPEN;
    const after = Number.isFinite(result?.orders) ? ` ל־${result.orders}` : "";
    const name = esc(p.name || `פריט ${p.item}`);
    return `<li><strong><bdi>${name}</bdi></strong>
<span>הזמנות ${after ? "מ־" : ""}${Number.isFinite(p.base) ? p.base : "—"}${after} · ${result?.grade === "UNREAD" ? "מדידה חסרה" : label}</span>
<a rel="nofollow" href="${checkUrl(p.item)}" aria-label="בדיקה עדכנית של ${name}">לבדיקת המוצר היום</a>
<a href="/deal-check?lang=he&amp;item=${p.item}">לחישוב כדאיות ושיתוף</a></li>`;
  }).join("");
  return `<section class="c" id="recent"><h2>מה קרה לבחירות הרדאר מ־${dm(latest.d)}?</h2>
<p class="sm">הגיליון האחרון שנפתח עם פריטי רדאר. משווים את מונה ההזמנות ל־30 יום ביום הבחירה ובבדיקת שלושת הימים. יעד הפגיעה הוא עלייה של 10% לפחות. הבדיקה העדכנית נפרדת מהציון ההיסטורי.</p>
<ul class="checks">${cards}</ul><a href="#sheet-${latest.d}">לגיליון המלא ולבחירות הדירוג הפשוט</a></section>`;
}

/** The static page (no script): the totals, every opened sheet with its sealed text, the sheets still closed. */
export function receiptsHtml(r) {
  const day = String(r?.generatedAt || "").slice(0, 10);
  const tot = (r?.totals || []).map((t) => {
    const lines = ORDER.filter((s) => t.sides?.[s]).map((s) => {
      const x = t.sides[s];
      return `<tr><td>${esc(SIDE_HE[s])}</td><td>${x.hits}/${x.graded}</td><td>${x.earlyHits}/${x.early}</td><td>${x.open}</td></tr>`;
    }).join("");
    const lead = Object.entries(t.leads || {}).filter(([, v]) => v).map(([k]) => SIDE_HE[k]);
    return `<section class="c"><h2>${t.h} ימים · קו הפגיעה +${t.line}% בהזמנות</h2>
<p class="st">${t.ruled ? (lead.length ? `<b>מוביל לפי הכלל:</b> ${esc(lead.join(" · "))}` : "<b>בבדיקה.</b> הכלל שנכתב מראש עוד מחכה למספיק בקרים.") : "קו ליווי בלבד: הכלל נקרא ב־7 וב־14 ימים."} בקרים שקיבלו ציון: ${t.mornings}</p>
<table><thead><tr><th>מי בחר</th><th>פגיעות / קיבלו ציון</th><th>מתוכן מוקדמות</th><th>ממתינות</th></tr></thead><tbody>${lines}</tbody></table></section>`;
  }).join("\n");
  const opened = (r?.sheets || []).filter((s) => s.opened).reverse().map((s) => {
    const rows = (s.rows || []).map((p) => {
      const cells = (r.rule?.sides ? [3, 7, 14] : []).map((h) => { const g = p.store?.[h]; return `<td>${g ? `${esc(GRADE_HE[g.grade] || g.grade)}${Number.isFinite(g.orders) ? ` (${g.orders})` : ""}` : "—"}</td>`; }).join("");
      const what = canCheck(p.item) ? `<a href="${storeUrl(p.item)}" rel="nofollow noopener">${esc(p.name || `פריט ${p.item}`)}</a><br><a dir="rtl" rel="nofollow" href="${checkUrl(p.item)}">בדיקה היום</a>` : esc(p.name || "שם ממקור חיצוני");
      return `<tr><td>${esc(SIDE_HE[p.side] || p.side)}</td><td dir="ltr">${what}</td><td>${p.early === true ? "מוקדם" : p.early === false ? "כבר מוכר" : "נמדד חלקית"}</td><td>${p.base ?? "—"}</td>${cells}</tr>`;
    }).join("");
    return `<details class="c"><summary><b>הבוקר של ${dm(s.d)}</b> · ${s.picks} בחירות, ${s.early} מוקדמות · נפתח ב־${dm(s.opens)}</summary>
<p id="sheet-${esc(s.d)}" class="sm">החותם שהודפס ביומן הפומבי באותו בוקר, לפני כל תוצאה:</p><p class="hash" dir="ltr">${esc(s.sha256)}</p>
<table><thead><tr><th>מי בחר</th><th>מה</th><th>ביום החתימה</th><th>הזמנות ב־30 יום</th><th>3 ימים</th><th>7 ימים</th><th>14 ימים</th></tr></thead><tbody>${rows}</tbody></table>
<p class="sm">הטקסט החתום כולו (SHA-256 שלו הוא החותם שלמעלה):</p><pre dir="ltr">${esc(s.text)}</pre></details>`;
  }).join("\n");
  const closed = (r?.sheets || []).filter((s) => !s.opened).reverse().map((s) => `<li><b>${dm(s.d)}</b> · ${s.picks} בחירות חתומות, ${s.early} מוקדמות · נפתח ב־${dm(s.opens)} · <span class="hash" dir="ltr">${esc(s.sha256.slice(0, 16))}…</span></li>`).join("\n");
  return `<!doctype html>
<html lang="he" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>מוקדם וצודק · הקבלות של LikeLink Radar</title>
<meta name="description" content="כל בוקר הראדאר חותם מראש בחירות של מוצרים שהשוק עוד שקט בהם. שבוע אחר כך הגיליון נפתח: המוצר, המספר ביום החתימה והתוצאה, פגיעות ופספוסים יחד, מול דירוג פשוט ומול בחירה אקראית.">
<meta name="robots" content="index,follow,max-image-preview:large">
<link rel="canonical" href="${EARLY_HOME}/early">
<link rel="alternate" type="application/json" href="${EARLY_HOME}/early.json">
<style>
:root{--bg:#fbfbfd;--ink:#18181b;--mut:#52525b;--line:#e4e4e7;--ok:#047857;--card:#fff}
@media (prefers-color-scheme:dark){:root{--bg:#0b0b0d;--ink:#f4f4f5;--mut:#a1a1aa;--line:#27272a;--ok:#34d399;--card:#141417}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.6 Heebo,system-ui,sans-serif}
main{max-width:960px;margin:0 auto;padding:24px 16px 64px}h1{font-size:30px;margin:0 0 6px}h2{font-size:19px;margin:0 0 4px}
.lead,.sm,.st{color:var(--mut)}.sm{font-size:14px;margin:8px 0 2px}.st b{color:var(--ink)}
.c{background:var(--card);border:1px solid var(--line);padding:14px 16px;border-radius:20px;margin:12px 0;overflow-x:auto}
table{border-collapse:collapse;width:100%;font-size:14px;font-variant-numeric:tabular-nums}th,td{text-align:right;padding:6px 8px;border-bottom:1px solid var(--line);vertical-align:top}
th{color:var(--mut);font-weight:500}summary{cursor:pointer}.hash,pre{font:12px/1.5 ui-monospace,monospace;word-break:break-all;white-space:pre-wrap;text-align:left;margin:2px 0}
ul{padding:0 18px}li{margin:4px 0}a{color:inherit}
nav,.checks{display:flex;gap:12px;flex-wrap:wrap}nav a,.checks a{padding:10px 14px;border:1px solid var(--line);border-radius:12px;font-weight:700}nav a:first-child{background:var(--ok);color:var(--card);text-decoration:none}
.checks{list-style:none;padding:0;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,190px),1fr))}
.checks li{margin:0;display:flex;flex-direction:column;gap:8px;padding:12px;background:var(--bg);border-radius:14px;overflow-wrap:anywhere}
.checks a{margin-top:auto;text-align:center;color:var(--ok)}.checks span{font-size:14px}
details :target{outline:2px solid var(--ok)}a:focus-visible,summary:focus-visible{outline:3px solid var(--ok);outline-offset:2px}
</style>
</head>
<body>
<main>
<h1>מוקדם וצודק</h1>
<p class="lead">כל בוקר הראדאר חותם מראש רשימת בחירות: מוצרים שעולים, שהשוק עוד פתוח בהם ושהעולם עוד שקט לגביהם. לצידן נחתמות באותו רגע הבחירות של דירוג פשוט ושל בחירה אקראית. החותם מודפס ביומן פומבי ונשלח ליומני הביטקוין לפני כל תוצאה. שבוע אחר כך הגיליון נפתח כאן כולו, עם הפגיעות ועם הפספוסים.</p>
<p>עודכן: <time datetime="${esc(day)}" data-updated>${esc(day)}</time>${r?.since ? ` · גיליונות חתומים מאז ${dm(r.since)}` : ""} · <a href="${EARLY_HOME}/early.json">הקובץ לכלים ולמפתחים</a></p>
<nav aria-label="בדיקת מוצר ותוצאות"><a href="/magic">בדיקת מוצר משלי</a><a href="/radar">לרדאר הטרנדים</a><a href="/radar-data?lang=he">חיפוש בנתונים והורדה</a><a href="#results">לכל התוצאות</a></nav>
${recentChecks(r?.sheets || [])}
<h2 id="results">התוצאות עד היום, כמו שהן</h2>
${(r?.sheets || []).length && tot ? tot : '<p class="st">הגיליון החתום הראשון בדרך.</p>'}
${guardHtml(r?.sheets || [])}
${trialHtml(r?.sheets || [])}
<h2>גיליונות שנפתחו</h2>
${opened || '<p class="st">הגיליון הראשון נפתח שבוע אחרי החתימה שלו.</p>'}
<h2>גיליונות חתומים שממתינים ליום הפתיחה</h2>
<ul>
${closed || "<li>כל הגיליונות נפתחו.</li>"}
</ul>
<h2>איך בודקים לבד</h2>
<p class="sm">מעתיקים את הטקסט החתום של גיליון שנפתח, מחשבים לו SHA-256, ומשווים לחותם. אותו חותם מופיע ביומן הריצה הפומבי של אותו בוקר ב־GitHub, בשורה שמתחילה ב־race sealed. פגיעה ב־3 ימים היא עלייה של 10% בהזמנות, ב־7 ימים הכפלה, וב־14 ימים עלייה של 50%. מוביל נאמר כאן רק לפי הכלל שנכתב לפני הגיליון הראשון.</p>
</main>
</body>
</html>
`;
}
