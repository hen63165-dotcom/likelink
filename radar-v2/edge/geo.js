// 🔎 Radar V2 for search and answer engines (the owner, 29.11: "ChatGPT Search, Google, Perplexity, Claude
// should cite LikeLink every time a forecast is sealed or a proof is published"). Three things, all built only
// from V2's own public commitments (the day's SHA-256 root, its chain link, its signature and Bitcoin
// timestamps, and the graded result per contender); never a source, a weight, a threshold or how a pick is made:
//   /proof/<id>        an answer-first page per sealed day (seal-YYYYMMDD) and per graded horizon
//                      (grade-YYYYMMDD-hN): the answer, the verified number and the SHA-256 in the first screen,
//                      then how to check it, a FAQ, and schema.org Dataset + FAQPage JSON-LD (the same words);
//   /sitemap-v2.xml    every proof page, refreshed on every request (the newest first);
//   IndexNow + WebSub  pinged by the feed the moment a seal or a grade is published (feed.js), so Bing (whose
//                      index ChatGPT search draws on), Yandex, Seznam, Naver and feed readers hear at once.
// Pure where it can be: the page and the sitemap are strings from rows; the I/O is at the bottom.
import { SITE, db } from "./io.js";
import { lockOf } from "../lib/ledger.js";
import { merkleOfText } from "../lib/merkle.js";
import { RELEASE, releaseOfText } from "../lib/registry.js";

export const GEO = Object.freeze({
  indexNowKey: "1caa053a0d899c42b9c92e13e7a7cc2c", // public/1caa053a0d899c42b9c92e13e7a7cc2c.txt (live on the site)
  indexNowUrl: "https://api.indexnow.org/indexnow",
  hub: "https://pubsubhubbub.appspot.com/",
  feed: `${SITE}/api/v2/feed.xml`,
  start: "2026-11-30",
});

export const PROOF_ID = /^(?:seal-(\d{8})|grade-(\d{8})-h(3|7|14|30))$/;
const HEX = /^[0-9a-f]{64}$/;
const WHO = Object.freeze({ v2: "רדאר V2", rank: "הדירוג הפשוט", random: "הגרלה", twin: "התאום" });
const WHO_EN = Object.freeze({ v2: "Radar V2", rank: "The simple ranking", random: "Chance", twin: "The twin" });
const HORIZONS = Object.freeze([3, 7, 14, 30]);
const ORDER = ["v2", "rank", "random", "twin"];

const dayOf = (ymd) => `${ymd.slice(0, 4)}-${ymd.slice(4, 6)}-${ymd.slice(6, 8)}`;
export const heDay = (d) => `${Number(d.slice(8, 10))}.${Number(d.slice(5, 7))}.${d.slice(0, 4)}`;
const addDays = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const esc = (t) => String(t ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const ltr = (t) => `<bdi dir="ltr">${esc(t)}</bdi>`;
// JSON inside <script>: "<" is escaped so no text can close the tag.
const jsonLd = (o) => JSON.stringify(o).replace(/</g, "\\u003c");

/** Which proof an id names: { kind: "seal", d } or { kind: "grade", d, h }, or null. */
export function parseProofId(id) {
  const m = PROOF_ID.exec(String(id || ""));
  if (!m) return null;
  return m[1] ? { kind: "seal", d: dayOf(m[1]) } : { kind: "grade", d: dayOf(m[2]), h: Number(m[3]) };
}
export const sealId = (d) => `seal-${d.replace(/-/g, "")}`;
export const gradeId = (d, h) => `grade-${d.replace(/-/g, "")}-h${h}`;

/** The claims a sealed day holds (growth, arrival and trap books), from its public line counts. */
export const claimsOf = (books = {}) => Object.entries(books || {}).filter(([b]) => /^[gat]\d+$/.test(b)).reduce((s, [, x]) => s + (Number(x?.lines) || 0), 0);

/** The graded result of one sealed day and horizon: growth per contender (UNREAD left out), V2's arrivals and its
 *  traps apart (a trap HIT = it held under its line), the hits' lead days, and the claims provable alone. */
export function gradeOf(rows = [], d, h) {
  const by = {};
  const lead = [];
  const arrival = { hits: 0, graded: 0 };
  const trap = { held: 0, graded: 0 };
  const claims = [];
  for (const r of Array.isArray(rows) ? rows : []) {
    const p = r?.v2_predictions;
    if (!p || p.d !== d || Number(p.h) !== h || !ORDER.includes(p.contender) || r.result === "UNREAD") continue;
    if (Number.isInteger(r.i)) claims.push({ i: r.i, kind: p.kind || "g", contender: p.contender, result: r.result });
    if (p.kind === "a") { arrival.graded += 1; if (r.result === "HIT") { arrival.hits += 1; if (Number.isFinite(Number(r.lead_days))) lead.push(Number(r.lead_days)); } continue; }
    if (p.kind === "t") { trap.graded += 1; if (r.result === "HIT") trap.held += 1; continue; }
    const c = by[p.contender] || { hits: 0, graded: 0 };
    c.graded += 1;
    if (r.result === "HIT") { c.hits += 1; if (p.contender === "v2" && Number.isFinite(Number(r.lead_days))) lead.push(Number(r.lead_days)); }
    by[p.contender] = c;
  }
  lead.sort((a, b) => a - b);
  const median = lead.length ? (lead.length % 2 ? lead[(lead.length - 1) / 2] : (lead[lead.length / 2 - 1] + lead[lead.length / 2]) / 2) : null;
  return { by, arrival, trap, claims: claims.sort((a, b) => a.i - b.i), leadMedian: median, leadN: lead.length };
}

const pct = (c) => (c?.graded ? `${Math.round((c.hits / c.graded) * 1000) / 10}%` : "—");

const CSS = `:root{--bg:#fff;--ink:#0e1a2b;--muted:#4a5869;--rule:#dce4ee;--sky:#eef5fc;--ok:#0f6b3f;--slab:#0e1a2b;--on:#eef3f8}
@media (prefers-color-scheme:dark){:root{--bg:#0b1420;--ink:#eef3f8;--muted:#a9b6c5;--rule:#23313f;--sky:#0f1e2e;--ok:#7ddfa8;--slab:#13263a}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:17px/1.65 system-ui,-apple-system,"Segoe UI",Arial,sans-serif}
a{color:inherit;text-underline-offset:3px}main,header,footer{max-width:760px;margin:0 auto;padding:0 16px}
header{display:flex;justify-content:space-between;align-items:center;padding-block:16px;border-bottom:1px solid var(--rule)}header a{text-decoration:none}
h1{font-family:"Frank Ruhl Libre",Georgia,serif;font-size:clamp(28px,5.4vw,40px);line-height:1.2;margin:28px 0 12px}
.answer{font-size:19px;margin:0 0 16px}.slab{background:var(--slab);color:var(--on);border-radius:16px;padding:18px;margin:18px 0}
.slab dl{display:grid;grid-template-columns:max-content 1fr;gap:6px 14px;margin:0}.slab dt{opacity:.75}.slab dd{margin:0;overflow-wrap:anywhere}
.mono{font-family:ui-monospace,Menlo,Consolas,monospace;font-size:14px}h2{font-size:21px;margin:28px 0 8px}
table{border-collapse:collapse;width:100%}td,th{border-bottom:1px solid var(--rule);padding:8px;text-align:start}
.ok{color:var(--ok)}.muted{color:var(--muted)}footer{padding-block:28px;color:var(--muted);font-size:14px;border-top:1px solid var(--rule);margin-top:36px}
details{border:1px solid var(--rule);border-radius:12px;padding:10px 14px;margin:8px 0}summary{cursor:pointer}
@media (max-width:560px){.slab dl{grid-template-columns:1fr}}`;

const FAQ = (d) => [
  ["מה זה רדאר V2 של LikeLink?", "מערכת שמסמנת כל בוקר מוצרים שההזמנות שלהם מתחילות לעלות, ונועלת את התחזיות מראש בספר חתימות ציבורי. הציון של כל תחזית מתפרסם ביום שנקבע לה, גם כשהיא מחטיאה."],
  ["איך יודעים שהתחזית לא שונתה אחרי הנעילה?", `לכל יום יש טביעת אצבע (SHA-256) שנקשרת ליום שלפניו, נחתמת בחתימה דיגיטלית (Ed25519) ונשלחת לעיגון בביטקוין דרך OpenTimestamps. שינוי של אות אחת משנה את טביעת האצבע ושובר את השרשרת. את החישוב אפשר לעשות לבד מ־${SITE}/api/v2/verify/${d}.`],
  ["מתי מתפרסם הציון?", "תחזיות ל־3, 7, 14 ו־30 ימים מקבלות ציון ביום שנקבע להן. כל ציון נמדד מול הדירוג הפשוט ומול הגרלה על אותם ימים, וגם אזהרות המלכודת נבדקות באותו כלל."],
  ["האם זה ייעוץ השקעות?", "לא. זה רישום חתום של תחזיות מוצר ותוצאותיהן. קישורים לחנויות הם קישורי שותפים."],
];

function page({ title, description, canonical, h1, answer, slab, body, ld }) {
  return `<!doctype html><html lang="he" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(description)}"><link rel="canonical" href="${esc(canonical)}">
<meta name="robots" content="index,follow,max-image-preview:large,max-snippet:-1"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}"><meta property="og:url" content="${esc(canonical)}"><meta property="og:type" content="article"><meta property="og:site_name" content="LikeLink">
<link rel="alternate" type="application/atom+xml" href="${esc(GEO.feed)}" title="LikeLink · רדאר V2">
<style>${CSS}</style><script type="application/ld+json">${jsonLd(ld)}</script></head>
<body><header><a href="${SITE}/"><strong>LikeLink · רדאר V2</strong></a><a href="${SITE}/v2">ספר החתימות</a></header>
<main><h1>${h1}</h1><p class="answer">${answer}</p><div class="slab">${slab}</div>${body}</main>
<footer>כל תחזית ננעלת מראש לפני שהשוק זז — ללא אפשרות עריכה או שינוי בדיעבד. אין באמור ייעוץ השקעות. <a href="${SITE}/v2-terms">תנאי השימוש</a></footer></body></html>`;
}

const faqHtml = (faq) => `<h2>שאלות ותשובות</h2>${faq.map(([q, a]) => `<details><summary><strong>${esc(q)}</strong></summary><p>${esc(a)}</p></details>`).join("")}`;
const faqLd = (faq) => ({ "@type": "FAQPage", mainEntity: faq.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) });
const publisher = { "@type": "Organization", name: "LikeLink", url: `${SITE}/` };

/** The proof page of one sealed day. `e`: the ledger row. */
export function sealPage(e) {
  if (lockOf(e.books) === "NO_LOCK") return noLockPage(e);
  const d = e.d;
  const n = claimsOf(e.books);
  const id = sealId(d);
  const url = `${SITE}/proof/${id}`;
  const dues = HORIZONS.map((h) => heDay(addDays(d, h)));
  const faq = FAQ(d);
  const answer = `ב־${ltr(heDay(d))} נעל רדאר V2 ${n} תחזיות מוצר, לפני שהשוק זז. טביעת האצבע (SHA-256) של היום היא ${ltr(e.root.slice(0, 16))}…, והציונים מתפרסמים ב־${dues.map(ltr).join(", ")}.`;
  const slab = `<dl dir="ltr"><dt>sealed day</dt><dd>${esc(d)}</dd><dt>forecasts</dt><dd>${n}</dd><dt>root (SHA-256)</dt><dd class="mono">${esc(e.root)}</dd><dt>chain</dt><dd class="mono">${esc(e.chain)}</dd><dt>previous</dt><dd class="mono">${esc(e.prev)}</dd><dt>signature</dt><dd>${e.sig?.b64 ? `Ed25519 · kid ${esc(e.sig.kid || "")}` : "—"}</dd><dt>Bitcoin timestamps</dt><dd>${Array.isArray(e.ots) ? e.ots.length : 0} OpenTimestamps proof(s)</dd>${extraSlab(e)}</dl>`;
  const body = `<h2>חבילת אימות אופליין</h2><p>קובץ אחד עם כל מה שצריך כדי לבדוק את היום הזה במחשב שלך, בלי שרתי LikeLink: <a href="${SITE}/api/v2/bundle/${esc(d)}" download>הורדת חבילת האימות</a>. אחר כך: <span class="mono" dir="ltr">${esc(cliOf(`likelink-v2-proof-${d}.json`))}</span></p><h2>איך בודקים בעצמך</h2><ol><li>מורידים את רשומת היום: <a href="${SITE}/api/v2/verify/${esc(d)}" class="mono">/api/v2/verify/${esc(d)}</a>.</li><li>מחשבים SHA-256 לשורת השורש של היום ומשווים לשורש למעלה; אחר כך את החוליה מהשורש ומהחוליה הקודמת.</li><li>בודקים את החתימה במפתח שנחתם ביום הראשון, ואת קובצי ה־.ots ב־opentimestamps.org.</li></ol><p><a href="${SITE}/v2">לבדיקה המלאה בדפדפן</a> · <a href="${SITE}/">לדף הבית</a></p>${faqHtml(faq)}`;
  const ld = { "@context": "https://schema.org", "@graph": [
    { "@type": "Dataset", "@id": `${url}#dataset`, name: `רדאר V2 · התחזיות שננעלו ב־${heDay(d)}`, description: `${n} תחזיות מוצר שננעלו מראש ב־${d}. טביעת אצבע SHA-256 ${e.root}, שרשרת חתומה ועיגון בביטקוין. הציונים ב־3, 7, 14 ו־30 ימים.`, url, identifier: e.root, datePublished: d, creator: publisher, publisher, isAccessibleForFree: true, inLanguage: "he", distribution: [{ "@type": "DataDownload", encodingFormat: "application/json", contentUrl: `${SITE}/api/v2/verify/${d}` }] },
    faqLd(faq),
  ] };
  return page({ title: `רדאר V2 · ${n} תחזיות ננעלו ב־${heDay(d)} · LikeLink`, description: `ב־${heDay(d)} נעל רדאר V2 ${n} תחזיות מוצר לפני שהשוק זז. SHA-256 ${e.root.slice(0, 16)}… · שרשרת חתומה ועיגון בביטקוין · ציון בפומבי.`, canonical: url, h1: `רדאר V2 נעל ${n} תחזיות ב־${ltr(heDay(d))}, לפני שהשוק זז`, answer, slab, body, ld });
}

/** A day the input gate sealed as NO_LOCK: the day is in the chain, with no forecast in it (lib/gate.js). */
function noLockPage(e) {
  const d = e.d;
  const id = sealId(d);
  const url = `${SITE}/proof/${id}`;
  const faq = FAQ(d);
  const answer = `ב־${ltr(heDay(d))} רדאר V2 לא נעל תחזיות: הקלט של ריצת הבוקר לא היה שלם, ולכן היום נחתם כ־NO-LOCK. היום עצמו נכנס לשרשרת החתומה (SHA-256 ${ltr(e.root.slice(0, 16))}…), כך שאי אפשר להוסיף לו תחזית בדיעבד, ואין לו ציון.`;
  const slab = `<dl dir="ltr"><dt>sealed day</dt><dd>${esc(d)}</dd><dt>status</dt><dd>NO_LOCK (input gate)</dd><dt>forecasts</dt><dd>0</dd><dt>root (SHA-256)</dt><dd class="mono">${esc(e.root)}</dd><dt>chain</dt><dd class="mono">${esc(e.chain)}</dd><dt>previous</dt><dd class="mono">${esc(e.prev)}</dd><dt>signature</dt><dd>${e.sig?.b64 ? `Ed25519 · kid ${esc(e.sig.kid || "")}` : "—"}</dd><dt>Bitcoin timestamps</dt><dd>${Array.isArray(e.ots) ? e.ots.length : 0} OpenTimestamps proof(s)</dd></dl>`;
  const body = `<h2>למה אין תחזיות ביום הזה</h2><p>לפני כל נעילה הרדאר בודק שהקריאה של הבוקר שלמה ועדכנית. כשהיא לא, הוא לא נועל תחזיות על קלט חלקי ולא נותן ציונים באותו בוקר; הוא רושם את היום בספר כ־NO-LOCK, חותם ומעגן אותו כמו כל יום.</p><p><a href="${SITE}/api/v2/verify/${esc(d)}?book=i" class="mono">/api/v2/verify/${esc(d)}?book=i</a> · <a href="${SITE}/v2">לבדיקה המלאה בדפדפן</a> · <a href="${SITE}/">לדף הבית</a></p>${faqHtml(faq)}`;
  const ld = { "@context": "https://schema.org", "@graph": [
    { "@type": "Dataset", "@id": `${url}#dataset`, name: `רדאר V2 · ${heDay(d)} · NO-LOCK`, description: `ב־${d} רדאר V2 לא נעל תחזיות (NO-LOCK: קלט חלקי). היום נחתם בשרשרת: SHA-256 ${e.root}, חתימה ועיגון בביטקוין.`, url, identifier: e.root, datePublished: d, creator: publisher, publisher, isAccessibleForFree: true, inLanguage: "he", distribution: [{ "@type": "DataDownload", encodingFormat: "application/json", contentUrl: `${SITE}/api/v2/verify/${d}` }] },
    faqLd(faq),
  ] };
  return page({ title: `רדאר V2 · ${heDay(d)} · NO-LOCK · LikeLink`, description: `ב־${heDay(d)} רדאר V2 לא נעל תחזיות: הקלט של ריצת הבוקר לא היה שלם. היום נחתם בשרשרת כ־NO-LOCK.`, canonical: url, h1: `${ltr(heDay(d))} · NO-LOCK: היום נחתם בלי תחזיות`, answer, slab, body, ld });
}

/** The proof page of one graded horizon. `e`: the ledger row of the sealed day; `g`: gradeOf(...). */
export function gradePage(e, h, g) {
  const d = e.d;
  const id = gradeId(d, h);
  const url = `${SITE}/proof/${id}`;
  const v = g.by.v2 || { hits: 0, graded: 0 };
  const faq = FAQ(d);
  const answer = `מבין התחזיות שרדאר V2 נעל ב־${ltr(heDay(d))}, נבדקו ${v.graded} אחרי ${h} ימים: ${v.hits} פגעו (${ltr(pct(v))}). בדירוג הפשוט: ${g.by.rank ? `${g.by.rank.hits} מתוך ${g.by.rank.graded}` : "—"}; בהגרלה: ${g.by.random ? `${g.by.random.hits} מתוך ${g.by.random.graded}` : "—"}.`;
  const rows = ORDER.filter((k) => g.by[k]).map((k) => `<tr><td>${esc(WHO[k])}</td><td>${g.by[k].hits} / ${g.by[k].graded}</td><td>${ltr(pct(g.by[k]))}</td></tr>`).join("");
  const slab = `<dl dir="ltr"><dt>sealed day</dt><dd>${esc(d)}</dd><dt>horizon</dt><dd>${h} days · graded from ${esc(addDays(d, h))}</dd><dt>root (SHA-256)</dt><dd class="mono">${esc(e.root)}</dd><dt>chain</dt><dd class="mono">${esc(e.chain)}</dd><dt>Radar V2 hits</dt><dd>${v.hits} of ${v.graded}</dd>${g.leadN ? `<dt>lead time (median)</dt><dd>${g.leadMedian} days from the seal, ${g.leadN} hit(s)</dd>` : ""}</dl>`;
  const extra = `${g.arrival?.graded ? `<p>תחזיות הגעה לעולם: ${g.arrival.hits} מתוך ${g.arrival.graded} פגעו.</p>` : ""}${g.trap?.graded ? `<p>אזהרות מלכודת: ${g.trap.held} מתוך ${g.trap.graded} החזיקו (המוצר לא הגיע לקו שלו).</p>` : ""}`;
  const body = `<h2>התוצאה מול המדדים</h2><table><thead><tr><th>מי בחר</th><th>פגיעות</th><th>שיעור</th></tr></thead><tbody>${rows}</tbody></table>${extra}<p class="muted">ההחטאות נשארות בספר. תחזית שלא נקראה בזמן לא נספרת לאף צד.</p>${claimLinks(d, g.claims)}<h2>איך בודקים בעצמך</h2><p>הגיליון של היום הזה נחשף אחרי יום הבדיקה שלו, וכל אחד יכול לחשב את טביעת האצבע שלו מחדש: <a class="mono" href="${SITE}/api/v2/verify/${esc(d)}?book=g${h}">/api/v2/verify/${esc(d)}?book=g${h}</a>. <a href="${SITE}/proof/${sealId(d)}">הנעילה של אותו יום</a>.</p>${faqHtml(faq)}`;
  const ld = { "@context": "https://schema.org", "@graph": [
    { "@type": "Dataset", "@id": `${url}#dataset`, name: `רדאר V2 · ציון ${h} ימים לתחזיות של ${heDay(d)}`, description: `תחזיות שננעלו ב־${d} ונבדקו אחרי ${h} ימים: רדאר V2 ${v.hits} מתוך ${v.graded}. מול הדירוג הפשוט וההגרלה על אותם ימים.`, url, identifier: `${e.root}#g${h}`, datePublished: addDays(d, h), temporalCoverage: `${d}/${addDays(d, h)}`, creator: publisher, publisher, isAccessibleForFree: true, inLanguage: "he", distribution: [{ "@type": "DataDownload", encodingFormat: "application/json", contentUrl: `${SITE}/api/v2/verify/${d}?book=g${h}` }] },
    faqLd(faq),
  ] };
  return page({ title: `רדאר V2 · ציון ${h} ימים לתחזיות של ${heDay(d)} · LikeLink`, description: `רדאר V2: ${v.hits} מתוך ${v.graded} תחזיות שננעלו ב־${heDay(d)} פגעו אחרי ${h} ימים, מול הדירוג הפשוט וההגרלה. SHA-256 ${e.root.slice(0, 16)}…`, canonical: url, h1: `רדאר V2 · ציון ${h} ימים לתחזיות של ${ltr(heDay(d))}`, answer, slab, body, ld });
}

/* ---------------------------------------------------------- English (/en/proof/<id>, the owner, 29.11) */

const FAQ_EN = (d) => [
  ["What is LikeLink Radar V2?", "A system that flags, every morning, products whose orders are starting to rise, and locks each forecast in advance in a public sealed ledger. Every forecast is graded in public on its due day, misses included."],
  ["How do I know a forecast was not changed after it was locked?", `Each day has a SHA-256 root chained to the day before, signed with Ed25519 and anchored in Bitcoin through OpenTimestamps. Changing one character changes the root and breaks every later link. Recompute it yourself from ${SITE}/api/v2/verify/${d}, or download the offline proof bundle.`],
  ["When is a forecast graded?", "Forecasts for 3, 7, 14 and 30 days are graded on their due day, against the simple ranking and against chance on the same days, by the same rule."],
  ["Is this investment advice?", "No. It is a sealed record of product forecasts and their outcomes. Store links are affiliate links."],
];

function pageEn({ title, description, canonical, h1, answer, slab, body, ld }) {
  return `<!doctype html><html lang="en" dir="ltr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(description)}"><link rel="canonical" href="${esc(canonical)}">
<link rel="alternate" hreflang="he" href="${esc(canonical.replace("/en/proof/", "/proof/"))}"><link rel="alternate" hreflang="en" href="${esc(canonical)}">
<meta name="robots" content="index,follow,max-image-preview:large,max-snippet:-1"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}"><meta property="og:url" content="${esc(canonical)}"><meta property="og:type" content="article"><meta property="og:site_name" content="LikeLink">
<style>${CSS}</style><script type="application/ld+json">${jsonLd(ld)}</script></head>
<body><header><a href="${SITE}/en"><strong>LikeLink · Radar V2</strong></a><a href="${SITE}/en#verify">The sealed ledger</a></header>
<main><h1>${h1}</h1><p class="answer">${answer}</p><div class="slab">${slab}</div>${body}</main>
<footer>Every forecast is locked in advance, before the market moves, and cannot be edited afterwards. Not investment advice. <a href="${SITE}/v2-terms">Terms</a></footer></body></html>`;
}
const faqHtmlEn = (faq) => `<h2>Questions and answers</h2>${faq.map(([q, a]) => `<details><summary><strong>${esc(q)}</strong></summary><p>${esc(a)}</p></details>`).join("")}`;
const enDay = (d) => d;

/** The English proof page of one sealed day (a NO_LOCK day says so). */
export function sealPageEn(e) {
  const d = e.d;
  const id = sealId(d);
  const url = `${SITE}/en/proof/${id}`;
  const noLock = lockOf(e.books) === "NO_LOCK";
  const n = claimsOf(e.books);
  const faq = FAQ_EN(d);
  const answer = noLock
    ? `On ${esc(enDay(d))} Radar V2 locked no forecast: the morning's input was incomplete, so the day was sealed as NO-LOCK. The day itself is in the signed chain (SHA-256 ${esc(e.root.slice(0, 16))}…), so no forecast can be added to it afterwards.`
    : `On ${esc(enDay(d))} Radar V2 locked ${n} product forecasts before the market moved. The day's SHA-256 root is ${esc(e.root.slice(0, 16))}…, and the grades are published on ${HORIZONS.map((h) => esc(addDays(d, h))).join(", ")}.`;
  const slab = `<dl dir="ltr"><dt>sealed day</dt><dd>${esc(d)}</dd><dt>status</dt><dd>${noLock ? "NO_LOCK (input gate)" : "LOCK"}</dd><dt>forecasts</dt><dd>${noLock ? 0 : n}</dd><dt>root (SHA-256)</dt><dd class="mono">${esc(e.root)}</dd><dt>chain</dt><dd class="mono">${esc(e.chain)}</dd><dt>previous</dt><dd class="mono">${esc(e.prev)}</dd><dt>signature</dt><dd>${e.sig?.b64 ? `Ed25519 · kid ${esc(e.sig.kid || "")}` : "—"}</dd><dt>Bitcoin timestamps</dt><dd>${Array.isArray(e.ots) ? e.ots.length : 0} OpenTimestamps proof(s)</dd>${extraSlab(e)}</dl>`;
  const body = `<h2>Offline proof bundle</h2><p>One file with everything needed to check this day on your own computer, with no LikeLink server: <a href="${SITE}/api/v2/bundle/${esc(d)}" download>download the proof bundle</a>. Then: <span class="mono">${esc(cliOf(`likelink-v2-proof-${d}.json`))}</span></p><h2>Check it yourself</h2><ol><li>Download the day's record: <a href="${SITE}/api/v2/verify/${esc(d)}" class="mono">/api/v2/verify/${esc(d)}</a>.</li><li>Hash the day's root text with SHA-256 and compare it with the root above; then the chain link from the root and the previous link.</li><li>Check the signature with the key sealed on the first day, and the .ots files at opentimestamps.org.</li></ol><p><a href="${SITE}/en#verify">Full check in your browser</a> · <a href="${SITE}/proof/${id}">עברית</a></p>${faqHtmlEn(faq)}`;
  const ld = { "@context": "https://schema.org", "@graph": [
    { "@type": "Dataset", "@id": `${url}#dataset`, name: `LikeLink Radar V2 · forecasts sealed on ${d}`, description: noLock ? `On ${d} Radar V2 locked no forecast (NO-LOCK: partial input). The day is sealed in the chain: SHA-256 ${e.root}.` : `${n} product forecasts locked in advance on ${d}. SHA-256 root ${e.root}, a signed hash chain and a Bitcoin anchor. Graded after 3, 7, 14 and 30 days.`, url, identifier: e.root, datePublished: d, creator: publisher, publisher, isAccessibleForFree: true, inLanguage: "en", distribution: [{ "@type": "DataDownload", encodingFormat: "application/json", contentUrl: `${SITE}/api/v2/bundle/${d}` }] },
    faqLd(faq),
  ] };
  return pageEn({ title: `LikeLink Radar V2 · ${noLock ? "NO-LOCK" : `${n} forecasts sealed`} on ${d}`, description: noLock ? `On ${d} Radar V2 locked no forecast: the morning's input was incomplete. The day is sealed in the chain as NO-LOCK.` : `On ${d} Radar V2 locked ${n} product forecasts before the market moved. SHA-256 ${e.root.slice(0, 16)}… · signed chain · Bitcoin anchor · graded in public.`, canonical: url, h1: noLock ? `${esc(d)} · NO-LOCK: the day was sealed with no forecast` : `Radar V2 locked ${n} forecasts on ${esc(d)}, before the market moved`, answer, slab, body, ld });
}

/** The English proof page of one graded horizon. */
export function gradePageEn(e, h, g) {
  const d = e.d;
  const id = gradeId(d, h);
  const url = `${SITE}/en/proof/${id}`;
  const v = g.by.v2 || { hits: 0, graded: 0 };
  const faq = FAQ_EN(d);
  const answer = `Of the forecasts Radar V2 locked on ${esc(d)}, ${v.graded} were graded after ${h} days: ${v.hits} hit (${esc(pct(v))}). The simple ranking: ${g.by.rank ? `${g.by.rank.hits} of ${g.by.rank.graded}` : "—"}; chance: ${g.by.random ? `${g.by.random.hits} of ${g.by.random.graded}` : "—"}.`;
  const rows = ORDER.filter((k) => g.by[k]).map((k) => `<tr><td>${esc(WHO_EN[k])}</td><td>${g.by[k].hits} / ${g.by[k].graded}</td><td>${esc(pct(g.by[k]))}</td></tr>`).join("");
  const slab = `<dl dir="ltr"><dt>sealed day</dt><dd>${esc(d)}</dd><dt>horizon</dt><dd>${h} days · graded from ${esc(addDays(d, h))}</dd><dt>root (SHA-256)</dt><dd class="mono">${esc(e.root)}</dd><dt>chain</dt><dd class="mono">${esc(e.chain)}</dd><dt>Radar V2 hits</dt><dd>${v.hits} of ${v.graded}</dd>${g.leadN ? `<dt>lead time (median)</dt><dd>${g.leadMedian} days from the seal, ${g.leadN} hit(s)</dd>` : ""}</dl>`;
  const extra = `${g.arrival?.graded ? `<p>Arrival forecasts: ${g.arrival.hits} of ${g.arrival.graded} hit.</p>` : ""}${g.trap?.graded ? `<p>Trap warnings: ${g.trap.held} of ${g.trap.graded} held (the product stayed under its line).</p>` : ""}`;
  const body = `<h2>The result against the yardsticks</h2><table><thead><tr><th>Who picked</th><th>Hits</th><th>Share</th></tr></thead><tbody>${rows}</tbody></table>${extra}<p class="muted">Misses stay in the ledger. A forecast that was not read in time counts for no side.</p>${claimLinks(d, g.claims, true)}<p><a href="${SITE}/en/proof/${sealId(d)}">The seal of that day</a> · <a href="${SITE}/proof/${id}">עברית</a></p>${faqHtmlEn(faq)}`;
  const ld = { "@context": "https://schema.org", "@graph": [
    { "@type": "Dataset", "@id": `${url}#dataset`, name: `LikeLink Radar V2 · ${h}-day grade of the forecasts sealed on ${d}`, description: `Forecasts sealed on ${d} and graded after ${h} days: Radar V2 ${v.hits} of ${v.graded}, against the simple ranking and chance on the same days.`, url, identifier: `${e.root}#g${h}`, datePublished: addDays(d, h), temporalCoverage: `${d}/${addDays(d, h)}`, creator: publisher, publisher, isAccessibleForFree: true, inLanguage: "en", distribution: [{ "@type": "DataDownload", encodingFormat: "application/json", contentUrl: `${SITE}/api/v2/proofs/${d}` }] },
    faqLd(faq),
  ] };
  return pageEn({ title: `LikeLink Radar V2 · ${h}-day grade of the forecasts of ${d}`, description: `Radar V2: ${v.hits} of ${v.graded} forecasts sealed on ${d} hit after ${h} days, against the simple ranking and chance. SHA-256 ${e.root.slice(0, 16)}…`, canonical: url, h1: `Radar V2 · ${h}-day grade of the forecasts of ${esc(d)}`, answer, slab, body, ld });
}

const cliOf = (file) => `curl -sO https://raw.githubusercontent.com/hen63165-dotcom/likelink/main/scripts/radar-v2/verify-bundle.mjs && node verify-bundle.mjs ${file}`;
/** The slab's format-2 lines: the day's Merkle root over its salted claims and the release it sealed. */
function extraSlab(e) {
  const m = merkleOfText(e.revealed?.m);
  const r = releaseOfText(e.revealed?.r);
  return `${m ? `<dt>Merkle root</dt><dd class="mono">${esc(m.root)}</dd><dt>salted leaves</dt><dd>${m.n}</dd>` : ""}${r ? `<dt>release</dt><dd>engine ${esc(r.engine)} · creative ${esc(r.creative)} · security ${esc(r.security)}</dd>` : ""}`;
}
/** Each graded V2 claim of the day as its own downloadable proof (the claim alone, no other claim of the day). */
function claimLinks(d, claims = [], en = false) {
  const mine = (claims || []).filter((c) => c.contender === "v2").slice(0, 60);
  if (!mine.length) return "";
  const word = (c) => (en ? (c.result === "HIT" ? (c.kind === "t" ? "held" : "hit") : "miss") : (c.result === "HIT" ? (c.kind === "t" ? "החזיקה" : "פגעה") : "החטיאה"));
  const kindOf = (c) => (en ? ({ g: "growth", a: "arrival", t: "trap" }[c.kind] || "growth") : ({ g: "צמיחה", a: "הגעה", t: "מלכודת" }[c.kind] || "צמיחה"));
  return `<h2>${en ? "Prove one forecast alone" : "הוכחה של תחזית אחת לבד"}</h2><p class="muted">${en ? "Each file proves one graded forecast with its salted leaf and Merkle path, without opening any other forecast of that day." : "כל קובץ מוכיח תחזית אחת שקיבלה ציון, עם העלה המומלח שלה ומסלול המרקל, בלי לפתוח אף תחזית אחרת מאותו יום."}</p><ul>${mine.map((c) => `<li><a href="${SITE}/api/v2/proof/${esc(d)}/${c.i}" download>${en ? "forecast" : "תחזית"} ${ltr(`#${c.i}`)} · ${esc(kindOf(c))} · ${esc(word(c))}</a></li>`).join("")}</ul>`;
}

/** The sitemap of every proof page, the newest first. `days`: ledger rows; `posts`: published feed posts. */
export function sitemap(days = [], posts = []) {
  const urls = new Map();
  const add = (loc, lastmod) => { if (!urls.has(loc)) urls.set(loc, lastmod); };
  add(`${SITE}/`, null);
  add(`${SITE}/v2`, null);
  add(`${SITE}/en`, null);
  for (const p of posts) { const k = parseProofId(p.id); if (k) { add(`${SITE}/proof/${p.id}`, String(p.created_at || "").slice(0, 10) || null); add(`${SITE}/en/proof/${p.id}`, String(p.created_at || "").slice(0, 10) || null); } }
  for (const e of days) if (/^\d{4}-\d{2}-\d{2}$/.test(String(e.d)) && HEX.test(String(e.root))) { add(`${SITE}/proof/${sealId(e.d)}`, e.d); add(`${SITE}/en/proof/${sealId(e.d)}`, e.d); }
  const body = [...urls].map(([loc, lastmod]) => `<url><loc>${esc(loc)}</loc>${lastmod ? `<lastmod>${esc(lastmod)}</lastmod>` : ""}</url>`).join("");
  return `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${body}</urlset>`;
}

/** The IndexNow request body for some of the site's own URLs (any other host is dropped). */
export function indexNowBody(urls = []) {
  const host = new URL(SITE).host;
  const list = [...new Set(urls.filter((u) => { try { return new URL(u).host === host; } catch { return false; } }))].slice(0, 100);
  return list.length ? { host, key: GEO.indexNowKey, keyLocation: `${SITE}/${GEO.indexNowKey}.txt`, urlList: list } : null;
}

/* ------------------------------------------------------------- I/O */

/** Pings IndexNow and the WebSub hub. Returns { indexnow: status|code, websub: status|code }; never throws. */
export async function announce(urls, fetchImpl = fetch) {
  const res = {};
  const body = indexNowBody(urls);
  if (body) {
    try { const r = await fetchImpl(GEO.indexNowUrl, { method: "POST", headers: { "content-type": "application/json; charset=utf-8" }, body: JSON.stringify(body) }); res.indexnow = r.status; } catch { res.indexnow = "unreachable"; }
  }
  try { const r = await fetchImpl(GEO.hub, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: `hub.mode=publish&hub.url=${encodeURIComponent(GEO.feed)}` }); res.websub = r.status; } catch { res.websub = "unreachable"; }
  return res;
}

const HTML_HEADERS = { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=600", "x-content-type-options": "nosniff", "referrer-policy": "strict-origin-when-cross-origin", "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; img-src 'self' data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'", "x-frame-options": "DENY" };

/** The public doors: /proof/<id> and /api/v2/sitemap.xml (also /sitemap-v2.xml through the site's rewrite). */
export async function geoRoute(req, path, { fail }) {
  if (req.method !== "GET" && req.method !== "HEAD") return null;
  if (path === "/api/v2/sitemap.xml") {
    const days = (await db("v2_ledger?select=d,root&order=d.desc&limit=1000")) || [];
    const posts = (await db("v2_growth_posts?published=is.true&select=id,created_at&order=created_at.desc&limit=1000")) || [];
    return new Response(sitemap(days, posts), { status: 200, headers: { "content-type": "application/xml; charset=utf-8", "cache-control": "public, max-age=600", "x-content-type-options": "nosniff" } });
  }
  const m = /^\/(en\/)?proof\/([a-z0-9-]{6,40})$/.exec(path);
  if (!m) return null;
  const en = Boolean(m[1]);
  const k = parseProofId(m[2]);
  if (!k) return fail("proof", "not_found", 404);
  const [e] = (await db(`v2_ledger?d=eq.${k.d}&select=d,root,prev,chain,books,ots,sig`)) || [];
  if (!e) return fail("proof", "not_sealed", 404);
  e.revealed = Object.fromEntries((((await db(`v2_ledger_reveals?d=eq.${k.d}&book=in.(m,r)&select=book,text`)) || [])).map((r) => [r.book, r.text]));
  const headers = en ? { ...HTML_HEADERS, "content-language": "en" } : HTML_HEADERS;
  if (k.kind === "seal") return new Response(en ? sealPageEn(e) : sealPage(e), { status: 200, headers });
  const rows = (await db(`v2_outcomes?select=result,lead_days,i:proof->i,v2_predictions!inner(d,h,contender,kind)&v2_predictions.d=eq.${k.d}&v2_predictions.h=eq.${k.h}&limit=5000`)) || [];
  const g = gradeOf(rows, k.d, k.h);
  if (!g.by.v2?.graded && !g.trap.graded && !g.arrival.graded) return fail("proof", "not_found", 404);
  return new Response(en ? gradePageEn(e, k.h, g) : gradePage(e, k.h, g), { status: 200, headers });
}
