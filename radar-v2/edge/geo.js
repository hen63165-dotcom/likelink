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

export const GEO = Object.freeze({
  indexNowKey: "1caa053a0d899c42b9c92e13e7a7cc2c", // public/1caa053a0d899c42b9c92e13e7a7cc2c.txt (live on the site)
  indexNowUrl: "https://api.indexnow.org/indexnow",
  hub: "https://pubsubhubbub.appspot.com/",
  feed: `${SITE}/api/v2/feed.xml`,
  start: "2026-11-30",
});

export const PROOF_ID = /^(?:seal-(\d{8})|grade-(\d{8})-h(7|14|30))$/;
const HEX = /^[0-9a-f]{64}$/;
const WHO = Object.freeze({ v2: "רדאר V2", rank: "הדירוג הפשוט", random: "הגרלה", twin: "התאום" });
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

/** The claims a sealed day holds (growth and arrival books), from its public line counts. */
export const claimsOf = (books = {}) => Object.entries(books || {}).filter(([b]) => /^[ga]\d+$/.test(b)).reduce((s, [, x]) => s + (Number(x?.lines) || 0), 0);

/** The graded result of one sealed day and horizon, per contender (UNREAD left out), and the hits' lead days. */
export function gradeOf(rows = [], d, h) {
  const by = {};
  const lead = [];
  for (const r of Array.isArray(rows) ? rows : []) {
    const p = r?.v2_predictions;
    if (!p || p.d !== d || Number(p.h) !== h || !ORDER.includes(p.contender) || r.result === "UNREAD") continue;
    const c = by[p.contender] || { hits: 0, graded: 0 };
    c.graded += 1;
    if (r.result === "HIT") { c.hits += 1; if (p.contender === "v2" && Number.isFinite(Number(r.lead_days))) lead.push(Number(r.lead_days)); }
    by[p.contender] = c;
  }
  lead.sort((a, b) => a - b);
  const median = lead.length ? (lead.length % 2 ? lead[(lead.length - 1) / 2] : (lead[lead.length / 2 - 1] + lead[lead.length / 2]) / 2) : null;
  return { by, leadMedian: median, leadN: lead.length };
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
  ["מתי מתפרסם הציון?", "תחזיות ל־7, 14 ו־30 ימים מקבלות ציון ביום שנקבע להן. כל ציון נמדד מול הדירוג הפשוט ומול הגרלה על אותם ימים."],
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
  const dues = [7, 14, 30].map((h) => heDay(addDays(d, h)));
  const faq = FAQ(d);
  const answer = `ב־${ltr(heDay(d))} נעל רדאר V2 ${n} תחזיות מוצר, לפני שהשוק זז. טביעת האצבע (SHA-256) של היום היא ${ltr(e.root.slice(0, 16))}…, והציונים מתפרסמים ב־${dues.map(ltr).join(", ")}.`;
  const slab = `<dl dir="ltr"><dt>sealed day</dt><dd>${esc(d)}</dd><dt>forecasts</dt><dd>${n}</dd><dt>root (SHA-256)</dt><dd class="mono">${esc(e.root)}</dd><dt>chain</dt><dd class="mono">${esc(e.chain)}</dd><dt>previous</dt><dd class="mono">${esc(e.prev)}</dd><dt>signature</dt><dd>${e.sig?.b64 ? `Ed25519 · kid ${esc(e.sig.kid || "")}` : "—"}</dd><dt>Bitcoin timestamps</dt><dd>${Array.isArray(e.ots) ? e.ots.length : 0} OpenTimestamps proof(s)</dd></dl>`;
  const body = `<h2>איך בודקים בעצמך</h2><ol><li>מורידים את רשומת היום: <a href="${SITE}/api/v2/verify/${esc(d)}" class="mono">/api/v2/verify/${esc(d)}</a>.</li><li>מחשבים SHA-256 לשורת השורש של היום ומשווים לשורש למעלה; אחר כך את החוליה מהשורש ומהחוליה הקודמת.</li><li>בודקים את החתימה במפתח שנחתם ביום הראשון, ואת קובצי ה־.ots ב־opentimestamps.org.</li></ol><p><a href="${SITE}/v2">לבדיקה המלאה בדפדפן</a> · <a href="${SITE}/">לדף הבית</a></p>${faqHtml(faq)}`;
  const ld = { "@context": "https://schema.org", "@graph": [
    { "@type": "Dataset", "@id": `${url}#dataset`, name: `רדאר V2 · התחזיות שננעלו ב־${heDay(d)}`, description: `${n} תחזיות מוצר שננעלו מראש ב־${d}. טביעת אצבע SHA-256 ${e.root}, שרשרת חתומה ועיגון בביטקוין. הציונים ב־7, 14 ו־30 ימים.`, url, identifier: e.root, datePublished: d, creator: publisher, publisher, isAccessibleForFree: true, inLanguage: "he", distribution: [{ "@type": "DataDownload", encodingFormat: "application/json", contentUrl: `${SITE}/api/v2/verify/${d}` }] },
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
  const body = `<h2>התוצאה מול המדדים</h2><table><thead><tr><th>מי בחר</th><th>פגיעות</th><th>שיעור</th></tr></thead><tbody>${rows}</tbody></table><p class="muted">ההחטאות נשארות בספר. תחזית שלא נקראה בזמן לא נספרת לאף צד.</p><h2>איך בודקים בעצמך</h2><p>הגיליון של היום הזה נחשף אחרי יום הבדיקה שלו, וכל אחד יכול לחשב את טביעת האצבע שלו מחדש: <a class="mono" href="${SITE}/api/v2/verify/${esc(d)}?book=g${h}">/api/v2/verify/${esc(d)}?book=g${h}</a>. <a href="${SITE}/proof/${sealId(d)}">הנעילה של אותו יום</a>.</p>${faqHtml(faq)}`;
  const ld = { "@context": "https://schema.org", "@graph": [
    { "@type": "Dataset", "@id": `${url}#dataset`, name: `רדאר V2 · ציון ${h} ימים לתחזיות של ${heDay(d)}`, description: `תחזיות שננעלו ב־${d} ונבדקו אחרי ${h} ימים: רדאר V2 ${v.hits} מתוך ${v.graded}. מול הדירוג הפשוט וההגרלה על אותם ימים.`, url, identifier: `${e.root}#g${h}`, datePublished: addDays(d, h), temporalCoverage: `${d}/${addDays(d, h)}`, creator: publisher, publisher, isAccessibleForFree: true, inLanguage: "he", distribution: [{ "@type": "DataDownload", encodingFormat: "application/json", contentUrl: `${SITE}/api/v2/verify/${d}?book=g${h}` }] },
    faqLd(faq),
  ] };
  return page({ title: `רדאר V2 · ציון ${h} ימים לתחזיות של ${heDay(d)} · LikeLink`, description: `רדאר V2: ${v.hits} מתוך ${v.graded} תחזיות שננעלו ב־${heDay(d)} פגעו אחרי ${h} ימים, מול הדירוג הפשוט וההגרלה. SHA-256 ${e.root.slice(0, 16)}…`, canonical: url, h1: `רדאר V2 · ציון ${h} ימים לתחזיות של ${ltr(heDay(d))}`, answer, slab, body, ld });
}

/** The sitemap of every proof page, the newest first. `days`: ledger rows; `posts`: published feed posts. */
export function sitemap(days = [], posts = []) {
  const urls = new Map();
  const add = (loc, lastmod) => { if (!urls.has(loc)) urls.set(loc, lastmod); };
  add(`${SITE}/`, null);
  add(`${SITE}/v2`, null);
  for (const p of posts) { const k = parseProofId(p.id); if (k) add(`${SITE}/proof/${p.id}`, String(p.created_at || "").slice(0, 10) || null); }
  for (const e of days) if (/^\d{4}-\d{2}-\d{2}$/.test(String(e.d)) && HEX.test(String(e.root))) add(`${SITE}/proof/${sealId(e.d)}`, e.d);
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
  const m = /^\/proof\/([a-z0-9-]{6,40})$/.exec(path);
  if (!m) return null;
  const k = parseProofId(m[1]);
  if (!k) return fail("proof", "not_found", 404);
  const [e] = (await db(`v2_ledger?d=eq.${k.d}&select=d,root,prev,chain,books,ots,sig`)) || [];
  if (!e) return fail("proof", "not_sealed", 404);
  if (k.kind === "seal") return new Response(sealPage(e), { status: 200, headers: HTML_HEADERS });
  const rows = (await db(`v2_outcomes?select=result,lead_days,v2_predictions!inner(d,h,contender)&v2_predictions.d=eq.${k.d}&v2_predictions.h=eq.${k.h}&limit=5000`)) || [];
  const g = gradeOf(rows, k.d, k.h);
  if (!g.by.v2?.graded) return fail("proof", "not_found", 404);
  return new Response(gradePage(e, k.h, g), { status: 200, headers: HTML_HEADERS });
}
