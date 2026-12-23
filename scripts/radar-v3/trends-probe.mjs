// 🌍 A probe, not a door yet: do Google's own daily trending searches (the public RSS, one request a country, no key)
// name products at all? For every country of the world gap: its robots rules first, then the feed; counts how many
// trending terms hold a product word and how many of those show in two or more countries. Kept nowhere.
//   node scripts/radar-v3/trends-probe.mjs
import { GAP_COUNTRIES } from "../../src/lib/growth/worldGap.js";
import { robotsAllows } from "../../src/lib/growth/israelGap.js";

const UA = "LikeLink2-radar/1.0 (+https://likelink.ai)";
const HOST = "https://trends.google.com";
const PATH = "/trending/rss";
// Product words in the languages the feeds are written in (a small list on purpose: a probe).
const PRODUCT = /\b(watch|bag|shoes?|sneakers?|boots?|dress|jacket|coat|hoodie|toy|doll|plush|squishy|lamp|mug|cup|tumbler|bottle|perfume|lipstick|blush|serum|necklace|earrings?|ring|bracelet|sunglasses|phone case|headphones|earbuds|backpack|wallet|keychain|blanket|pillow|candle|lego|labubu|stanley|dupe)\b|שעון|תיק|נעלי|צעצוע|בובה|מנורה|כוס|בושם|שרשרת|עגילי|טבעת|צמיד|uhr|tasche|schuhe|spielzeug|montre|sac |chaussures|jouet|reloj|bolso|zapatillas|juguete|orologio|borsa|scarpe|giocattolo|relógio|bolsa|tênis|brinquedo|時計|バッグ|おもちゃ|시계|가방|장난감/i;

const text = async (url) => { try { const r = await fetch(url, { headers: { "user-agent": UA, accept: "*/*" }, signal: AbortSignal.timeout(15_000) }); return { status: r.status, body: r.status === 200 ? await r.text() : "" }; } catch { return { status: 0, body: "" }; } };
const decode = (s) => s.replace(/<!\[CDATA\[|\]\]>/g, "").replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").trim(); // &amp; last: never unescaped twice

const robots = await text(`${HOST}/robots.txt`);
const open = robotsAllows(robots.status, robots.body, PATH);
console.log(`trends probe: robots.txt ${robots.status} · the feed's path is ${open ? "open" : "closed: nothing asked"}`);
if (!open) process.exit(0);
const byTerm = new Map();
let answered = 0, terms = 0, product = 0;
const perCountry = [];
for (const c of GAP_COUNTRIES) {
  const geo = String(c.id).toUpperCase();
  const r = await text(`${HOST}${PATH}?geo=${geo}`);
  const titles = [...r.body.matchAll(/<item>[\s\S]*?<title>([\s\S]*?)<\/title>/g)].map((m) => decode(m[1]).toLowerCase()).filter(Boolean);
  if (r.status === 200 && titles.length) answered++;
  let p = 0;
  for (const t of titles) {
    terms++;
    if (!PRODUCT.test(t)) continue;
    p++; product++;
    if (!byTerm.has(t)) byTerm.set(t, new Set());
    byTerm.get(t).add(geo);
  }
  perCountry.push(`${geo}:${r.status === 200 ? `${titles.length}/${p}` : `http_${r.status}`}`);
  await new Promise((res) => setTimeout(res, 400));
}
console.log(`trends probe: countries asked ${GAP_COUNTRIES.length}, answered ${answered} · trending terms ${terms} · holding a product word ${product} (${terms ? Math.round((product / terms) * 1000) / 10 : 0}%) · distinct ${byTerm.size} · in two or more countries ${[...byTerm.values()].filter((s) => s.size >= 2).length}`);
console.log(`trends probe: per country (terms/product): ${perCountry.join(" ")}`);
console.log(`trends probe: the product terms (Google's own public trending searches): ${[...byTerm.entries()].sort((a, b) => b[1].size - a[1].size).slice(0, 40).map(([t, s]) => `${t} [${[...s].join(",")}]`).join(" · ") || "-"}`);
