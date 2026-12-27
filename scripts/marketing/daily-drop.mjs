// The daily drop page (src/lib/growth/dailyDrop.js): every morning GitHub
// Pages serves https://hen63165-dotcom.github.io/likelink/drop/ — today's
// video and the post for every network, with copy buttons. Run by
// .github/workflows/deploy-frontend.yml (daily schedule + every deploy) after
// the reels feed:
//   node scripts/marketing/daily-drop.mjs dist
// Trends: Google Trends' public daily feed for Israel. When it cannot be read
// the drop simply has no trend angle (never an invented one).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { listedFromSnapshot } from "../prerender-products.mjs";
import { buildDrop, pickProduct } from "../../src/lib/growth/dailyDrop.js";
import { buildDailyEditShare } from "../../src/lib/v2/dailyEditShare.js";
import { buildDailyCatalog } from "../../src/lib/v2/dailyCatalog.js";
import { buildCreatorPost } from "../../src/lib/growth/recruit.js";
import { parseTrendsRss } from "../../src/lib/growth/likeloop.js";
import { currentMoment } from "../../src/lib/moments.js";

const TRENDS_URL = "https://trends.google.com/trending/rss?geo=IL";
const esc = (v) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export async function readTrends(fetchImpl = fetch) {
  try {
    const res = await fetchImpl(TRENDS_URL, { signal: AbortSignal.timeout(10_000) });
    return res.ok ? parseTrendsRss(await res.text()) : [];
  } catch {
    return [];
  }
}

const REASON = {
  trend: (d) => `חם היום בחיפושים בישראל: „${d.trend.term}” (Google Trends), והוא מתאים למוצר הזה.`,
  moment: (d) => `מתאים לתקופה: ${d.moment?.title || ""}.`,
  rotation: () => "התור היומי: כל מוצר עם וידאו מקבל את היום שלו.",
};

function block(title, items) {
  return `<section class="card"><h2>${esc(title)}</h2>${items.join("")}</section>`;
}
function copyField(label, text, rows = 4) {
  return `<label class="f"><span>${esc(label)}</span><textarea readonly rows="${rows}">${esc(text)}</textarea><button type="button" class="copy">העתקה</button></label>`;
}

/** Today's creator-recruitment post (recruit.js), from the owner's own account. */
function creatorBlock(c) {
  const p = c.posts;
  return block("פוסט גיוס יוצרות להיום", [
    `<p class="note">מהחשבון שלך, בלי מוצר: מזמין יוצרות לפתוח דף ב־LikeLink2. כל רשת עם קישור משלה ל־/join, כדי לראות מאיפה מגיעות ההרשמות.</p>`,
    copyField("טקסט על המסך (אינסטגרם / טיקטוק)", p.instagram.onScreen.join("\n"), 1),
    copyField("כיתוב לאינסטגרם", p.instagram.caption, 9),
    copyField("קישור לביו באינסטגרם", p.instagram.bioLink, 1),
    copyField("כיתוב לטיקטוק", p.tiktok.caption, 6),
    copyField("קישור לביו בטיקטוק", p.tiktok.bioLink, 1),
    copyField("וואטסאפ", p.whatsapp.text, 5),
    copyField("פייסבוק", p.facebook.text, 7),
  ]);
}

/** Only the same verified Daily Edit rows; other existing video/recruitment
 * material is not re-labelled a daily trend. Nothing is dispatched by this page. */
export function dailyEditBlock(kit) {
  if (!kit) return "";
  const messages = {
    EVIDENCE_UNAVAILABLE: "עותק הראיות אינו זמין.",
    OWNER_UNVERIFIED: "ממתינים לאימות שיוך השותפים.",
    NO_VERIFIED_PICKS: "עדיין אין בחירת טרנד מאומתת להיום.",
    QUIET_HOURS: "שעות שקטות, לא מכינים הודעות להפצה."
  };
  if (kit.status !== "PREPARED") return block("The Daily Edit · הבחירות המאומתות", [
    `<p class="note">${esc(messages[kit.status] || "אין חבילת פרסום מאומתת זמינה.")}</p>`
  ]);
  const labels = {telegram:"Telegram",whatsapp:"WhatsApp",facebook:"Facebook",instagram:"Instagram",pinterest:"Pinterest",google_business:"Google Business",x:"X",threads:"Threads",tiktok:"TikTok",youtube:"YouTube"};
  const articles = kit.picks.map(p => ({...p, images:[...new Set(p.images)].slice(0,5)})).map(p => `<article class="verified-pick"><div class="verified-gallery" data-count="${p.images.length}">${p.images.map((u,i) => `<img src="${esc(u)}" alt="${i === 0 ? esc(p.title) : ""}" loading="lazy">`).join("")}</div>
  <div class="edit-caption"><small lang="en" dir="ltr">THE DAILY EDIT</small><h3 dir="auto">${esc(p.title)}</h3><p class="note">₪${esc(p.priceILS.toFixed(2))} · מחיר שנמדד ב־${esc(kit.day)}</p></div>
  ${Object.entries(labels).map(([network,label]) => {
    const post = p.posts[network];
    if (!post) return "";
    const field = (lang, name) => {
      const val = post[lang];
      // The official share composers require a deliberate user click, never a send.
      const share = network === "whatsapp" ? "https://wa.me/?text=" + encodeURIComponent(val)
        : network === "telegram" ? "https://t.me/share/url?url=" + encodeURIComponent(post.url) + "&text=" + encodeURIComponent(val.replace(post.url,"").trim())
        : "";
      return `<div class="verified-field"><label><span>${esc(label)} · ${name}</span><textarea dir="auto" readonly rows="6" disabled>${esc(val)}</textarea></label>
        <div class="row"><button type="button" class="verified-copy" disabled>העתקה</button>${share ? `<button type="button" class="verified-open" data-share-url="${esc(share)}" disabled>פתיחת חלון שיתוף</button>` : ""}</div><p class="note" role="status" data-copy-status></p></div>`;
    };
    return `<details><summary>${esc(label)}</summary>${field("he","עברית")}${field("en","English")}</details>`;
  }).join("")}</article>`).join("");
  return `<section class="card" data-verified-from="${esc(kit.generatedAt)}" data-verified-until="${esc(kit.validUntil)}"><h2>The Daily Edit · הבחירות המאומתות</h2>
  <p class="note">הנוסחים הוכנו אוטומטית מהראיות של היום. לא נשלחו. יש לאמת את המחיר לפני השליחה בפועל. לכל רשת קישור מדידה משלה.</p>
  <p class="note" data-verified-status role="status">הפעלת כפתורי השיתוף דורשת בדיקת תוקף בדפדפן.</p>${articles}</section>`;
}

const verifiedCss = `
.verified-pick{border-block-start:1px solid var(--line);padding-block:18px}
.verified-pick h3{margin:10px 0 0}
.verified-gallery{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:3px;max-width:540px;margin:auto;border-radius:14px;overflow:hidden}
.edit-caption{max-width:540px;margin:18px auto;overflow-wrap:anywhere}
.edit-caption small{font:600 11px system-ui;letter-spacing:.18em}
.verified-gallery[data-count="4"]{grid-template-columns:repeat(3,minmax(0,1fr))}
.verified-gallery[data-count="5"]{grid-template-columns:repeat(6,minmax(0,1fr))}
.verified-gallery[data-count="5"] img{grid-column:span 3;aspect-ratio:4/3}
.verified-gallery[data-count="5"] img:nth-child(n+4){grid-column:span 2;aspect-ratio:1}
.verified-gallery[data-count="0"]{display:none}
.verified-gallery[data-count="1"]{grid-template-columns:1fr}
.verified-gallery img{display:block;width:100%;aspect-ratio:4/5;object-fit:contain;background:#f6f5f2;min-width:0}
.verified-gallery:is([data-count="3"],[data-count="4"],[data-count="5"]) img:first-child{grid-column:1/-1;aspect-ratio:5/4}
.verified-gallery[data-count="1"] img{max-height:520px}
.verified-pick:has(.verified-gallery[data-count="0"]) details{display:none}
.verified-pick details{border-block-end:1px solid var(--line)}
.verified-pick summary{cursor:pointer;font-weight:700;min-height:44px;display:flex;align-items:center}
.verified-field{margin:8px 0 14px}.verified-field span{display:block;font-size:13px}
.verified-field textarea{box-sizing:border-box;width:100%;max-width:100%;border:1px solid var(--line);color:var(--ink);background:var(--bg);border-radius:10px;padding:8px;font:inherit}
.verified-copy,.verified-open{min-height:44px;border-radius:8px;border:1px solid var(--line);padding:8px 14px;color:var(--ink);background:var(--card);font:inherit;cursor:pointer}
.verified-open{background:var(--gold);color:#1b1406;font-weight:700}.verified-pick button:disabled{opacity:.5;cursor:not-allowed}
.verified-pick button:focus-visible, .verified-pick summary:focus-visible{outline:2px solid var(--gold);outline-offset:3px}
[data-verified-until][data-expired="yes"] .verified-field{display:none}
`;

// All external share composers are gated at the actual click. No script posts.
const verifiedScript = `(function(){
var s=document.querySelector("[data-verified-until]");if(!s)return;
function valid(){var n=Date.now(),a=Date.parse(s.dataset.verifiedFrom),b=Date.parse(s.dataset.verifiedUntil);return Number.isFinite(a)&&Number.isFinite(b)&&a<=n&&n<b}
function refresh(){var ok=valid();s.dataset.expired=ok?"no":"yes";s.querySelectorAll(".verified-copy,.verified-open,textarea").forEach(function(e){e.disabled=!ok});s.querySelector("[data-verified-status]").textContent=ok?"הנוסחים בתוקף. טרם נשלחו.":"תוקף החבילה אינו תקף. אין להפיץ את הנוסחים האלו.";return ok}
s.querySelectorAll(".verified-copy").forEach(function(b){b.addEventListener("click",async function(){
if(!refresh())return;var field=b.closest(".verified-field"),t=field.querySelector("textarea"),status=field.querySelector("[data-copy-status]"),copied=false;
try{if(navigator.clipboard&&navigator.clipboard.writeText){await navigator.clipboard.writeText(t.value);copied=true}else{t.select();copied=document.execCommand("copy")===true}}catch(e){if(!valid()){refresh();return}try{t.select();copied=document.execCommand("copy")===true}catch(e){}}
if(!refresh())return;status.textContent=copied?"הטקסט הועתק. לא נשלח.":"ההעתקה לא אושרה בדפדפן. אפשר לבחור את הטקסט ולהעתיק ידנית.";
})});
s.querySelectorAll(".verified-open").forEach(function(b){b.addEventListener("click",function(){if(!refresh())return;var u=b.dataset.shareUrl;if(u.startsWith("https://wa.me/?text=")||u.startsWith("https://t.me/share/url?"))location.assign(u)})});
s.querySelectorAll(".verified-gallery img").forEach(function(img){function hide(){var gallery=img.closest(".verified-gallery");if(!gallery)return;var alt=img.alt;img.remove();var remaining=gallery.querySelectorAll("img");gallery.dataset.count=String(remaining.length);if(alt&&remaining.length)remaining[0].alt=alt;}img.addEventListener("error",hide);if(img.complete&&!img.naturalWidth)hide()});
refresh();setInterval(refresh,30000);document.addEventListener("visibilitychange",refresh);
})();`;

/** Standalone even on days when there is no video. */
export function verifiedSharePage(kit) {
  return `<!doctype html><html lang="he" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>The Daily Edit · ערכת שיתוף LikeLink</title>
<style>:root{--bg:#f5f0e9;--card:#fffdfa;--ink:#241e1a;--mute:#5a4e43;--line:#d6cabe;--gold:#e9c46a}*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.6 system-ui,sans-serif}main{max-width:740px;margin:auto;padding:16px}.card{background:var(--card);padding:clamp(14px,3vw,24px);border:1px solid var(--line);border-radius:18px}.note{color:var(--mute);font-size:14px}.row{display:flex;flex-wrap:wrap;gap:8px}a{color:inherit}h1{font-size:clamp(24px,5vw,38px)}${verifiedCss}</style></head><body><main><h1>ערכת השיתוף היומית</h1><p><a href="https://likelink.ai/shop">לחנות LikeLink</a></p>${dailyEditBlock(kit)}</main><script>${verifiedScript}</script></body></html>`;
}

/** The page: plain HTML, no app bundle, works on a phone. */
export function dropPage(d, { trends = [], creators = null, dailyEdit = null } = {}) {
  const p = d.posts;
  const wa = `https://wa.me/?text=${encodeURIComponent(p.whatsapp.text)}`;
  const tg = `https://t.me/share/url?url=${encodeURIComponent(d.product.link)}&text=${encodeURIComponent(p.telegram.text)}`;
  const video = d.video
    ? `<video src="../media/reels/${esc(d.video.file)}" ${d.video.poster ? `poster="../media/reels/${esc(d.video.poster)}"` : ""} controls playsinline muted loop preload="metadata"></video>
       <a class="btn" href="../media/reels/${esc(d.video.file)}" download>הורדת הסרטון</a>
       <p class="note">${esc((d.video.labels || []).join(" · "))}</p>`
    : `<p class="note">אין היום וידאו.</p>`;
  const hot = trends.slice(0, 8).map((t) => `<li>${esc(t.term)}${t.traffic ? ` <small>${esc(t.traffic)}</small>` : ""}</li>`).join("");
  return `<!doctype html>
<html lang="he" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>הדרופ היומי · ${esc(d.date)} | LikeLink2</title>
<style>
:root{--bg:#0f0d12;--card:#19161f;--ink:#f6f2ea;--mute:#b9b2c4;--gold:#e9c46a;--line:#2b2633}
@media (prefers-color-scheme:light){:root{--bg:#f7f5f2;--card:#fff;--ink:#16131a;--mute:#5d5866;--line:#e6e1da}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.6 system-ui,"Heebo","Noto Sans Hebrew",sans-serif}
main{max-width:720px;margin:0 auto;padding:20px 16px 60px}h1{font-size:30px;margin:6px 0 4px}h2{font-size:19px;margin:0 0 10px}
.kicker{color:var(--gold);font-weight:700;letter-spacing:.3px}.note{color:var(--mute);font-size:13.5px;margin:6px 0 0}
.card{background:var(--card);border:1px solid var(--line);border-radius:18px;padding:16px;margin:14px 0}
video{width:100%;max-height:70vh;border-radius:14px;background:#000}
.btn{display:inline-block;margin-top:10px;background:var(--gold);color:#1b1406;font-weight:800;padding:10px 18px;border-radius:999px;text-decoration:none}
.row{display:flex;flex-wrap:wrap;gap:8px}.row .btn{margin-top:0}
.f{display:block;margin:10px 0}.f span{display:block;font-size:13px;color:var(--mute);margin-bottom:4px}
textarea{width:100%;background:transparent;color:var(--ink);border:1px solid var(--line);border-radius:12px;padding:10px;font:inherit;font-size:14.5px;resize:vertical}
.copy{margin-top:6px;background:transparent;color:var(--ink);border:1px solid var(--line);border-radius:999px;padding:6px 14px;font:inherit;font-size:13px;cursor:pointer}
${verifiedCss}
ol,ul{margin:6px 0;padding-inline-start:20px}small{color:var(--mute)}a{color:var(--gold)}
</style></head><body><main>
<p class="kicker">הדרופ היומי · ${esc(d.date)}</p>
<h1>${esc(d.hooks[0] || d.product.title)}</h1>
<p class="note">${esc(REASON[d.reason]?.(d) || "")} המוצר: <a href="${esc(d.product.link)}">${esc(d.product.title)}</a></p>
${dailyEditBlock(dailyEdit)}
<p class="note"><a href="./verified.html">לערכת השיתוף המאומתת המלאה</a></p>
<section class="card">${video}</section>
${block("איך מעלים בדקה", [`<ol><li>מורידים את הסרטון (הכפתור למעלה).</li><li>פותחים טיקטוק או אינסטגרם, מעלים, ומוסיפים סאונד טרנדי בעוצמה נמוכה.</li><li>מעתיקים את הטקסט של הרשת ומדביקים.</li><li>כדאי לנסות לפרסם בערב, בין 20:00 ל־21:30, ולענות לתגובות בשעה הראשונה.</li></ol>`])}
${block("טיקטוק", [`<p class="note"><a class="btn" href="../tiktok/">עמוד הטיקטוק המלא: 2 טיקטוקים מוכנים להיום, שקפים, תסריט ומה למדנו</a></p>`, copyField("טקסט על המסך (באפליקציה)", p.tiktok.onScreen.join("\n"), 2), copyField("כיתוב", p.tiktok.caption, 7), copyField("קישור לביו", p.tiktok.bioLink, 1)])}
${block("אינסטגרם רילס", [copyField("טקסט על המסך", p.instagram.onScreen.join("\n"), 1), copyField("כיתוב", p.instagram.caption, 10), `<p class="note">מי שכותבת "רוצה" מקבלת את הקישור בפרטי, כשבוט התגובות מחובר.</p>`])}
${block("יוטיוב שורטס", [copyField("כותרת", p.shorts.title, 1), copyField("תיאור", p.shorts.description, 4)])}
${block("וואטסאפ וטלגרם", [copyField("וואטסאפ (סטטוס או קבוצה)", p.whatsapp.text, 4), `<div class="row"><a class="btn" href="${esc(wa)}">שליחה בוואטסאפ</a><a class="btn" href="${esc(tg)}">שיתוף בטלגרם</a></div>`, copyField("טלגרם", p.telegram.text, 7)])}
${block("פייסבוק", [copyField("פוסט", p.facebook.text, 7)])}
${block("סטורי", [copyField("סקר בסטורי", p.story.poll, 1), copyField("קישור לסטיקר", p.story.link, 1)])}
${block("פתיחות נוספות לנסות", [`<ul>${d.hooks.map((h) => `<li>${esc(h)}</li>`).join("")}</ul>`])}
${creators?.safe ? creatorBlock(creators) : ""}
${hot ? block("מה חם היום בחיפושים בישראל", [`<ul>${hot}</ul><p class="note">מקור: Google Trends. נכנס לפוסט רק כשמתאים באמת למוצר.</p>`]) : ""}
<p class="note">כל הטקסטים נבדקים: בלי מחירים שמתיישנים, בלי „רק היום” ו„נשארו אחרונים”, בלי ביקורות או מכירות מומצאות, ועם #פרסומת בהתחלה.</p>
</main>
<script>document.querySelectorAll(".copy").forEach(function(b){b.addEventListener("click",async function(){var t=b.previousElementSibling,ok=false;t.select();try{if(navigator.clipboard&&navigator.clipboard.writeText){await navigator.clipboard.writeText(t.value);ok=true}else ok=document.execCommand("copy")===true}catch(e){try{ok=document.execCommand("copy")===true}catch(e){}}b.textContent=ok?"הועתק ✓":"העתקה ידנית";setTimeout(function(){b.textContent="העתקה"},1600)})});
${verifiedScript}</script>
</body></html>
`;
}

export async function writeDailyDrop({ dist = "dist", now = Date.now(), fetchImpl = fetch } = {}) {
  const snapshot = join(dist, "snapshot", "kv.json");
  const reelsIndex = join(dist, "media", "reels", "index.json");
  // The verified photo/post kit does not depend on the video feed. A missing
  // or empty catalog gives an explicit unavailable/quiet artifact, never stale copy.
  let doc = null;
  try { if (existsSync(snapshot)) doc = JSON.parse(readFileSync(snapshot, "utf8")); } catch { /* unavailable */ }
  const products = doc ? listedFromSnapshot(doc).products.map((x) => x.product) : [];
  const dailyEdit = buildDailyEditShare(doc,products,{now});
  const catalog = buildDailyCatalog(doc,products,{now});
  const out = join(dist, "drop");
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, "daily-catalog.json"), `${JSON.stringify(catalog, null, 1)}\n`);
  writeFileSync(join(out, "verified.json"), `${JSON.stringify(dailyEdit, null, 1)}\n`);
  writeFileSync(join(out, "verified.html"), verifiedSharePage(dailyEdit));
  if (!doc || !existsSync(reelsIndex)) return { written: false, reason: "no catalog copy or reels feed in dist", dailyEdit: dailyEdit.status, dailyCatalog: {status:catalog.status,verified:catalog.verified,examined:catalog.examined,rejected:catalog.rejected} };
  const reels = JSON.parse(readFileSync(reelsIndex, "utf8")).reels || [];
  const trends = await readTrends(fetchImpl);
  const moment = currentMoment(now);
  const pick = pickProduct({ products, reels, trends, moment, now });
  if (!pick) return { written: false, reason: "no product with a video", dailyEdit: dailyEdit.status, dailyCatalog: {status:catalog.status,verified:catalog.verified,examined:catalog.examined,rejected:catalog.rejected} };
  const drop = buildDrop({ ...pick, moment, now });
  const creators = buildCreatorPost({ now });
  writeFileSync(join(out, "index.html"), dropPage(drop, { trends, creators, dailyEdit }));
  writeFileSync(join(out, "today.json"), `${JSON.stringify({ ...drop, creators, trendsRead: trends.length, dailyEdit }, null, 1)}\n`);
  return { written: true, product: drop.product.id, reason: drop.reason, trends: trends.length, dailyEdit: dailyEdit.status, dailyCatalog: {status:catalog.status,verified:catalog.verified,examined:catalog.examined,rejected:catalog.rejected} };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const r = await writeDailyDrop({ dist: process.argv[2] || "dist" });
  console.log(r.written ? `daily-drop: ${r.product} (${r.reason}; ${r.trends} trend(s) read)` : `daily-drop: skipped (${r.reason})`);
  console.log("daily-catalog:", JSON.stringify(r.dailyCatalog));
  console.log(`daily-edit-share: ${r.dailyEdit || "UNKNOWN"} (prepared only; nothing sent)`);
}
