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
  const articles = kit.picks.map(p => `<article class="verified-pick"><div class="verified-gallery">${p.images.slice(0,3).map((u,i) => `<img src="${esc(u)}" alt="${i === 0 ? esc(p.title) : ""}" loading="lazy">`).join("")}</div>
  <h3>${esc(p.title)}</h3><p class="note">₪${esc(p.priceILS.toFixed(2))} · מחיר שנמדד ב־${esc(kit.day)}</p>
  <details><summary>נוסח Telegram ו־WhatsApp בעברית ובאנגלית</summary>
  ${copyField("Telegram · עברית",p.posts.telegram.he,6)}
  ${copyField("WhatsApp · עברית",p.posts.whatsapp.he,6)}
  ${copyField("Telegram · English",p.posts.telegram.en,6)}
  ${copyField("WhatsApp · English",p.posts.whatsapp.en,6)}</details></article>`).join("");
  return `<section class="card" data-verified-until="${esc(kit.validUntil)}"><h2>The Daily Edit · הבחירות המאומתות</h2>
  <p class="note">הנוסחים הוכנו אוטומטית מהראיות של היום. לא נשלחו. יש לאמת את המחיר לפני השליחה בפועל.</p>
  <p class="note" data-verified-status role="status"></p>${articles}</section>`;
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
.verified-pick{border-block-start:1px solid var(--line);padding-block:18px}.verified-pick h3{margin:10px 0 0}.verified-gallery{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}.verified-gallery img{width:100%;aspect-ratio:4/5;object-fit:contain;border-radius:10px;background:var(--bg)}.verified-gallery img:first-child{grid-column:span 3;max-height:350px}.verified-pick summary{cursor:pointer;font-weight:700;min-height:44px;display:flex;align-items:center}.verified-pick button:disabled{opacity:.5;cursor:not-allowed}
ol,ul{margin:6px 0;padding-inline-start:20px}small{color:var(--mute)}a{color:var(--gold)}
</style></head><body><main>
<p class="kicker">הדרופ היומי · ${esc(d.date)}</p>
<h1>${esc(d.hooks[0] || d.product.title)}</h1>
<p class="note">${esc(REASON[d.reason]?.(d) || "")} המוצר: <a href="${esc(d.product.link)}">${esc(d.product.title)}</a></p>
${dailyEditBlock(dailyEdit)}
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
<script>document.querySelectorAll(".copy").forEach(function(b){b.addEventListener("click",function(){var gate=b.closest("[data-verified-until]");if(gate&&!(Date.now()<Date.parse(gate.dataset.verifiedUntil)))return;var t=b.previousElementSibling;t.select();try{navigator.clipboard.writeText(t.value)}catch(e){document.execCommand("copy")}b.textContent="הועתק ✓";setTimeout(function(){b.textContent="העתקה"},1600)})});
(function(){var s=document.querySelector("[data-verified-until]");if(!s)return;function expire(){var t=Date.parse(s.dataset.verifiedUntil);if(Number.isFinite(t)&&Date.now()<t)return;s.querySelectorAll(".copy,textarea").forEach(function(e){e.disabled=true});s.querySelector("[data-verified-status]").textContent="תוקף החבילה הסתיים. אין להפיץ את הנוסחים האלו."; }expire();setInterval(expire,30000);document.addEventListener("visibilitychange",expire)})();</script>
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
  const out = join(dist, "drop");
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, "verified.json"), `${JSON.stringify(dailyEdit, null, 1)}\n`);
  if (!doc || !existsSync(reelsIndex)) return { written: false, reason: "no catalog copy or reels feed in dist", dailyEdit: dailyEdit.status };
  const reels = JSON.parse(readFileSync(reelsIndex, "utf8")).reels || [];
  const trends = await readTrends(fetchImpl);
  const moment = currentMoment(now);
  const pick = pickProduct({ products, reels, trends, moment, now });
  if (!pick) return { written: false, reason: "no product with a video", dailyEdit: dailyEdit.status };
  const drop = buildDrop({ ...pick, moment, now });
  const creators = buildCreatorPost({ now });
  writeFileSync(join(out, "index.html"), dropPage(drop, { trends, creators, dailyEdit }));
  writeFileSync(join(out, "today.json"), `${JSON.stringify({ ...drop, creators, trendsRead: trends.length, dailyEdit }, null, 1)}\n`);
  return { written: true, product: drop.product.id, reason: drop.reason, trends: trends.length, dailyEdit: dailyEdit.status };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const r = await writeDailyDrop({ dist: process.argv[2] || "dist" });
  console.log(r.written ? `daily-drop: ${r.product} (${r.reason}; ${r.trends} trend(s) read)` : `daily-drop: skipped (${r.reason})`);
  console.log(`daily-edit-share: ${r.dailyEdit || "UNKNOWN"} (prepared only; nothing sent)`);
}
