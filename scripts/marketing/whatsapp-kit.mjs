import { stylePosts, pressIdeas } from "../../src/lib/growth/styleEditKit.js";
// The WhatsApp group kit page (src/lib/growth/whatsappKit.js): every deploy GitHub Pages serves
// https://hen63165-dotcom.github.io/likelink/whatsapp/ — today's posts for the owner's own WhatsApp group
// or channel, each a collage of the store's photos + the text, with one button that hands both to the
// phone's share sheet (she picks the group; WhatsApp sends it). Nothing is posted from here: WhatsApp gives
// no program a legal way to post into a group.
//   node scripts/marketing/whatsapp-kit.mjs dist
// Reads the catalog copy merged with the live cloud (like the pins feed; WA_LIVE=0: the copy alone) and the
// radar's public board in dist/radar/board.json (its keep list = today's HOT site products).
import { cleanOpenList } from "../../src/lib/growth/openListView.js";
import { dupePlan, isDupe } from "../../src/lib/growth/dupeLane.js";
import { identityRefusalStrict } from "../../src/lib/growth/storeGate.js";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { listedFromSnapshot } from "../prerender-products.mjs";
import { kitOf, waEligible, waPost, outfitNote } from "../../src/lib/growth/whatsappKit.js";
import { candidatesFrom, dailyPicks, rankCandidates, whatsappPost } from "../../src/lib/growth/channelEngine.js";
import { PRODUCTION_ORIGIN } from "../../src/constants/domain.js";

const esc = (v) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const SAFE_FILE = /^[a-z0-9-]{1,60}$/i;

// Show the short destination in the card. Copy/share retain the full attributed URL.
function previewCaption(post) {
  return String(post.text || "").split("\n").map(line => {
    if (line === post.link && line.startsWith(PRODUCTION_ORIGIN + "/")) {
      const label = line.split("?")[0];
      return '<a class="url" dir="ltr" rel="sponsored noopener" target="_blank" href="' + esc(line) + '">' + esc(label) + '</a>';
    }
    return esc(line);
  }).join("\n");
}

// Independent of the subscription board. Observations for research only,
// never serialized to today.json or passed to the Telegram sender.
export function trendLinks(raw, day) {
  const list = cleanOpenList(raw);
  if (!list || list.d.replaceAll("-", "") !== day) return "";
  const rows = list.open.filter(o => {
    const source = raw.open.find(x => String(x?.id) === o.id);
    return source?.title && o.title && o.weekPct >= 10 && o.orders > 0 &&
      !identityRefusalStrict(source.title) && !identityRefusalStrict(o.title);
  }).slice(0,4).map(o => {
    const url = PRODUCTION_ORIGIN + "/magic?u=" + encodeURIComponent("https://www.aliexpress.com/item/" + o.id + ".html");
    const title = o.title.match(/מייבש שיער|כובע בייסבול|לק ג[׳']ל|מגפוני שרוכים|טייץ מתרחב|נעלי בלרינה|קליפס שיער|צעיף מרובע|תיק צד/)?.[0]
      || (/שרשרת/.test(o.title) && /בצורת לב/.test(o.title) ? "שרשרת עם תליון לב" : o.title.split(",")[0].trim());
    return '<li><a href="' + esc(url) + '">' + esc(title || o.title) + '</a> · עלייה של ' + o.weekPct + '% בהזמנות בשבוע</li>';
  });
  return rows.length ? '<section class="note measured"><h2>מה עלה השבוע?</h2><p>נתוני הזמנות מ־AliExpress ליום ' + esc(list.d) + '. לחצו לבדיקת המוצר. הנתונים מתארים את השינוי שנמדד עד יום הבדיקה.</p><ul>' + rows.join("") + '</ul></section>' : "";
}

/** The page: plain HTML that works on a phone; every post has its picture, its text and the send button. */
export function kitPage(kit, { groupLink = "", verifiedPage = false, openList = null, press = [] } = {}) {
  const cards = kit.posts.map((p) => `
  <section class="card">
    <img src="${esc(p.file)}" alt="${esc(p.title)}" loading="lazy" width="540" height="540">
    <div class="caption" dir="rtl">${previewCaption(p)}</div>
    <textarea readonly hidden rows="9">${esc(p.text)}</textarea>
    <div class="row">
      <button type="button" class="send">שיתוף ידני</button>
      <button type="button" class="copy">העתקת הטקסט</button>
      <a class="save" href="${esc(p.file)}" download>שמירת התמונה</a>
    </div>
    <p class="why">${p.why === "style" ? "לפי סגנון · " + esc(p.style) : p.why === "review" ? "דיופ לבדיקה ידנית · שוק עמוס או עתיר באזז" : p.why === "engine" ? (p.dupe ? "דיופ · בחירת הרדאר" : "📡 בחירה של הרדאר") : p.why === "hot" ? "🔥 חם עכשיו לפי הרדאר" : "🆕 נוסף לחנות לאחרונה"}</p>
  </section>`).join("");
  return `<!doctype html>
<html lang="he" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>הפוסטים לקבוצת הוואטסאפ · ${esc(kit.day)}</title>
<style>
body{margin:0;background:#e9efeb;color:#1b1410;font:16px/1.5 system-ui,-apple-system,"Segoe UI",Heebo,Arial,sans-serif}
main{overflow-wrap:anywhere;max-width:560px;margin:0 auto;padding:16px}
h1{font-size:24px;margin:8px 0}
.note{background:#fff;border-radius:14px;padding:12px 14px;margin:10px 0;font-size:15px}
.card{background:#fff;border-radius:18px;padding:12px;margin:16px 0;box-shadow:0 4px 18px rgba(0,0,0,.07);overflow:hidden}
.card img{width:100%;height:auto;border-radius:12px;display:block}
.caption{white-space:pre-line;overflow-wrap:anywhere;font-size:18px;line-height:1.52;margin:14px 4px;color:#19251f}
.caption::first-line{font-weight:750}
.url{display:inline-block;max-width:100%;color:#09674e;font-size:15px;text-decoration:underline;overflow-wrap:anywhere}
textarea{width:100%;box-sizing:border-box;margin-top:10px;border:1px solid #e5dccf;border-radius:10px;padding:8px;font:15px/1.5 inherit;resize:vertical}
.row{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px}
button,.save{border:0;border-radius:999px;padding:10px 16px;font:700 15px inherit;cursor:pointer;text-decoration:none}
.send{background:#1fa855;color:#fff;flex:1 1 100%}
.copy,.save{background:#efe6da;color:#3b2616}
.why{margin:8px 2px 0;font-size:14px;color:#6b5240}
</style></head><body><main>
<h1>הפוסטים להיום · ${esc(kit.day.slice(6, 8))}.${esc(kit.day.slice(4, 6))}</h1>
<p class="note">בוחרים שיתוף ואז את הקבוצה בוואטסאפ. לפני השליחה בדקו שהתמונה, הקישור וגילוי השותפים מופיעים יחד. אם חסר טקסט, העתיקו אותו מהכרטיס והדביקו בכיתוב התמונה.</p>
<p id="expired" role="alert" hidden>תוקף הערכה עבר. רעננו את העמוד לקבלת ערכה עדכנית.</p>
${groupLink ? `<p class="note"><a href="${esc(groupLink)}">הצטרפות לקבוצה בוואטסאפ</a></p>` : ""}
${verifiedPage ? '<section class="note"><h2>The Daily Edit · בחירות מאומתות</h2><p>אותם מוצרים שאושרו במדף היומי, עם נוסחים בעברית ובאנגלית ותוקף מוגבל. פרסום דורש בחירה ושליחה שלך.</p><a class="save" href="../drop/verified.html">לערכת השיתוף המאומתת</a></section>' : ""}
${trendLinks(openList,kit.day)}
${press.length ? `<section class="note measured"><h2>מה מופיע השבוע במדורי האופנה?</h2>
<p>לחצי לחיפוש לפי סגנון. מספר המקורות מציין סיקור בעיתונות בלבד.</p>
${press.map(row=>`<p><a href="${esc(PRODUCTION_ORIGIN)}/magic?q=${encodeURIComponent(row.name)}">${esc(row.name)}</a> · ${esc(row.outlets)} מקורות · ${esc(row.date.slice(5).split("-").reverse().join("."))}</p>`).join("")}</section>` : ""}
<h2>מוכנים לשיתוף</h2><p class="note">בדקו את התמונות והמחיר לפני השיתוף. פריט חדש בחנות לא בהכרח נמצא במגמת עלייה.</p>
${cards || '<p class="note">היום אין מוצרים חדשים לקבוצה. מחר בבוקר הרדאר בודק שוב.</p>'}
</main>
<script>
function fresh() {
  var valid = new Date().toISOString().slice(0,10).replace(/-/g,"") === "${esc(kit.day)}";
  document.getElementById("expired").hidden = valid;
  document.querySelectorAll(".card,.measured").forEach(function (c) { c.hidden = !valid; });
  return valid;
}
fresh();
window.addEventListener("pageshow",fresh);
document.addEventListener("visibilitychange",fresh);
document.querySelectorAll(".card").forEach(function (card) {
  var text = card.querySelector("textarea").value;
  var img = card.querySelector("img");
  card.querySelector(".copy").addEventListener("click", async function () {
    if (!fresh()) return;
    var box = card.querySelector("textarea"), ok = false;
    try { if(navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(text); ok = true; }
      else { box.hidden=false; box.select(); ok = document.execCommand("copy") === true; }
    } catch(e) { try { box.hidden=false; box.select(); ok = document.execCommand("copy") === true; } catch(e) {} }
    box.hidden=ok;
    this.textContent = ok ? "הועתק ✓" : "בחרו והעתיקו ידנית";
  });
  var button = card.querySelector(".send"), file;
  button.textContent = "פתיחת וואטסאפ עם טקסט בלבד";
  async function prepare() {
    if (!navigator.canShare || !navigator.share) return;
    try {
      var res = await fetch(img.src);
      if (!res.ok) return;
      var blob = await res.blob(), sig = new Uint8Array(await blob.slice(0,3).arrayBuffer());
      if (blob.type !== "image/jpeg" || sig[0] !== 255 || sig[1] !== 216 || sig[2] !== 255) return;
      var photo = new File([blob], "post.jpg", { type: "image/jpeg" });
      if (navigator.canShare({ files: [photo], text: text })) {
        file = photo;
        button.textContent = "שיתוף תמונה וטקסט";
      }
    } catch (e) { /* text-only fallback */ }
  }
  if (img.complete && img.naturalWidth) prepare();
  else img.addEventListener("load", prepare, {once:true});
  button.addEventListener("click", async function () {
    if (!fresh()) return;
    if (!file) { location.href = "https://wa.me/?text=" + encodeURIComponent(text); return; }
    try { await navigator.share({ files: [file], text: text }); }
    catch (e) {
      if (e && e.name === "AbortError") return;
      file = null;
      button.textContent = "השיתוף נכשל — פתיחת וואטסאפ עם טקסט בלבד";
    }
  });
});
</script></body></html>`;
}

async function download(url, file) {
  const res = await fetch(url, { signal: AbortSignal.timeout(20_000) });
  if (!res.ok || !/^image\//.test(res.headers.get("content-type") || "")) throw new Error(`photo ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < 4000 || buf.length > 15_000_000) throw new Error("photo size");
  writeFileSync(file, buf);
}

export async function writeKit({ dist = "dist", catalog = null, now = Date.now(), groupLink = process.env.WA_GROUP_LINK || "" } = {}) {
  const snapshot = join(dist, "snapshot", "kv.json");
  const doc = catalog || (existsSync(snapshot) ? JSON.parse(readFileSync(snapshot, "utf8")) : null);
  if (!doc) return { posts: 0, reason: "no catalog" };
  const listed = new Set(listedFromSnapshot(doc).products.map((x) => x.product.id));
  const raw = (doc.keys?.["marketplace:products"] || []).filter((p) => listed.has(p?.id));
  const boardFile = join(dist, "radar", "board.json");
  const board = existsSync(boardFile) ? JSON.parse(readFileSync(boardFile, "utf8")) : null;
  const keepIds = (board?.site?.keep || []).map((k) => k?.id).filter(Boolean);
  const kit = kitOf({ products: raw, keepIds, now });
  // 📡 The same engine as Telegram (channelEngine.js) comes first: the day's strongest radar finds, one
  // per trend, in the same post format, with the Telegram channel's join link.
  const enginePosts = [];
  try {
    const ranked = rankCandidates(candidatesFrom(board, raw, { now, siteOrigin: PRODUCTION_ORIGIN }), { now }).ranked;
    const lane = dupePlan(board, raw, {now, siteOrigin: PRODUCTION_ORIGIN});
    console.log("dupe candidates", JSON.stringify(lane.counts), "teaser", board?.teaser === true);
    const seen=new Set();
    const rankedForKit = [...ranked,...lane.ranked.slice(0,2)].filter(c=>{
      if(identityRefusalStrict(c.storeTitle || c.title) || identityRefusalStrict(c.title)) return false;
      const keys=[...(c.keys||[]),c.itemId && "id:"+c.itemId,c.image && "img:"+c.image].filter(Boolean);
      if(keys.some(k=>seen.has(k)))return false;
      keys.forEach(k=>seen.add(k));
      return true;
    });
    for (const c of dailyPicks(rankedForKit, { max: 6 })) {
      if (identityRefusalStrict(c.storeTitle || c.title) || identityRefusalStrict(c.title)) continue;
      const link = c.linkKind === "site"
        ? `${c.link}?utm_source=whatsapp&utm_medium=group&utm_campaign=${encodeURIComponent(c.productId || c.itemId)}`
        : `${PRODUCTION_ORIGIN}/magic?u=${encodeURIComponent(`https://www.aliexpress.com/item/${c.itemId}.html`)}&utm_source=whatsapp&utm_medium=group`;
      // The dupe lane uses OPEN only for scoring. Never pass it to the caption.
      const customerPick = c.lane === "dupe"
        ? { ...c, market: { state: c.market.was }, sellers: null, discovery: null }
        : c;
      const post = whatsappPost(customerPick, { link, join: { telegram: process.env.TG_CHANNEL_LINK || "" } });
      const same = raw.find(x=>x.id===c.productId && String(x.id).replace(/^ae-/,"")===String(c.itemId) && waEligible(x));
      const urls = same ? waPost(same,{now}).images : [];
      const photos = [...new Set([c.image,...urls].filter(Boolean))].slice(0,5);
      const [,idea,tip] = outfitNote(c.title,c.kind);
      const caption = post.text.replace("שכולן רוצות עכשיו","שעלה בסריקה").replace("דיופ ללוק של מותגי העל שעלה בסריקה","דיופ בהשראת אופנת המותגים");
      const text = idea ? caption.replace("👉 "+link, idea+"\n"+tip+"\n\nלרכישה 👇\n"+link) : caption;
      enginePosts.push({ id: `e-${c.itemId || c.productId}`, title: c.title, text: text.length<=1024?text:caption, link, images: photos, why: c.lane === "dupe" ? "review" : "engine", dupe: isDupe(c), itemId: c.itemId });
    }
  } catch (e) { console.log(`engine posts skipped: ${String(e?.message || e).slice(0, 120)}`); }
  const engineItems = new Set(enginePosts.map((p) => p.itemId).filter(Boolean));
  kit.posts = [...enginePosts, ...kit.posts.filter((p) => !engineItems.has(String(p.id || "").replace(/^ae-/, "")))];
  const styles = stylePosts(raw,kit.posts,now);
  kit.posts.splice(enginePosts.length,0,...styles);
  let press = [];
  const clock = join(dist,"radar","dupe.json");
  if (existsSync(clock)) {
    try { press = pressIdeas(JSON.parse(readFileSync(clock,"utf8")),now); }
    catch { console.warn("Unreadable fashion report"); }
  }
  console.log("style suggestions",styles.length,"press searches",press.length);
  const out = join(dist, "whatsapp");
  rmSync(out, { recursive: true, force: true });
  mkdirSync(join(out, "tmp"), { recursive: true });
  const done = [];
  for (const p of kit.posts) {
    const name = String(p.id).replace(/[^a-z0-9-]/gi, "-").slice(0, 60);
    if (!SAFE_FILE.test(name)) continue;
    const files = [];
    for (const [k, u] of p.images.entries()) {
      const f = join(out, "tmp", `${name}-${k}.img`);
      try { await download(u, f); files.push(f); } catch { /* a photo that does not download is left out */ }
    }
    if (!files.length || (p.why === "style" && files.length < 2)) continue;
    try {
      execFileSync("python3", ["scripts/marketing/wa-collage.py", join(out, `${name}.jpg`), ...files]);
      done.push({ ...p, file: `${name}.jpg` });
    } catch (e) {
      console.log(`collage failed for ${p.id}: ${String(e.message || e).slice(0, 120)}`);
    }
  }
  rmSync(join(out, "tmp"), { recursive: true, force: true });
  const final = { day: kit.day, posts: done };
  let openList = null;
  try {
    const raw = JSON.parse(readFileSync(join(dist,"radar","open-list.json"),"utf8"));
    if (Array.isArray(raw?.open) && trendLinks(raw, final.day)) openList = raw;
  } catch { console.log("No readable open list for research links"); }
  writeFileSync(join(out, "index.html"), kitPage(final, { press, openList, groupLink, verifiedPage:existsSync(join(dist,"drop","verified.html")) }));
  writeFileSync(join(out, "today.json"), JSON.stringify({ day: final.day, posts: done.map(({ images, safe, ...x }) => x) }, null, 1));
  return { posts: done.length, hot: done.filter((x) => x.why === "hot").length, engine: done.filter((x) => x.why === "engine").length };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dist = process.argv[2] || "dist";
  let catalog = null, note = "copy only";
  const snapshot = join(dist, "snapshot", "kv.json");
  if (process.env.WA_LIVE !== "0" && existsSync(snapshot)) {
    const { buildCatalog } = await import("../catalog/live-catalog.mjs");
    const built = await buildCatalog(JSON.parse(readFileSync(snapshot, "utf8")));
    catalog = built.doc;
    note = built.live === "ok" ? `copy + ${built.added} live products` : `copy only (live catalog: ${built.live})`;
  }
  const r = await writeKit({ dist, catalog });
  console.log(r.reason ? `whatsapp-kit: ${r.reason}` : `whatsapp-kit: ${r.posts} post(s), ${r.engine} from the channel engine, ${r.hot} hot (${note})`);
}

// Independent public shopping data, never passed to a message sender.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href && process.env.GITHUB_ACTIONS==="true" && process.env.GITHUB_REF==="refs/heads/main" && process.env.WA_LIVE!=="0") {
  try {
    const { seasonalShelf }=await import("./seasonal-shelf.mjs");
    await seasonalShelf(process.argv[2] || "dist");
  } catch { console.warn("seasonal picks unavailable"); }
}
