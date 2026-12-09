// A probe before the launch door is written (the owner, 9.12, over a viral reel of a luxury house's blue blush the
// radar never saw): which open door names a big house's striking new product early, and how early? Read only, prints
// to the run's log: GDELT's daily news counts for a few phrases (the day the news first named each ≥ 3 times), this
// week's launch articles in beauty and fashion (their count and the product phrases in their titles), and what
// Google's search box completes after a house's name now. No key, robots read first where the door asks for it.
import { NEWS } from "../../src/lib/growth/newsSignal.js";
import { parseTimeline, firstNews } from "../../src/lib/growth/newsSignal.js";
import { askBox, boxDoor } from "./world.mjs";

const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const UA = "LikeLink2-radar/1.0 (+https://likelink2.vercel.app/radar)";

async function gdelt(params) {
  const url = `${NEWS.host}${NEWS.path}?${new URLSearchParams({ format: "json", ...params })}`;
  for (let i = 0; i < 3; i += 1) {
    try {
      const r = await fetch(url, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(30_000) });
      if (r.status === 429) { await pause(15_000 * (i + 1)); continue; }
      const t = await r.text();
      try { return JSON.parse(t); } catch { return { _raw: t.slice(0, 200), _status: r.status }; }
    } catch (e) { await pause(5000); }
  }
  return null;
}

const phrases = (process.env.PROBE_PHRASES || "blue blush|color changing blush|dior blush|ice blue blush|blush").split("|");
console.log("== news timeline (3 months), first day ≥ 3 articles ==");
for (const p of phrases) {
  const j = await gdelt({ query: `"${p}"`, mode: "timelinevolraw", timespan: "3m" });
  const tl = parseTimeline(j);
  const total = Array.isArray(tl) ? tl.reduce((s, x) => s + x.n, 0) : null;
  const top = Array.isArray(tl) ? [...tl].sort((a, b) => b.n - a.n).slice(0, 3).map((x) => `${x.d}:${x.n}`).join(" ") : "";
  console.log(`  "${p}": ${tl === null ? `unread ${JSON.stringify(j)?.slice(0, 120)}` : `articles ${total}, first≥3 ${firstNews(tl) || "-"}, peak ${top}`}`);
  await pause(NEWS.politeMs);
}

console.log("== this week's launch articles (beauty / fashion) ==");
const q = '(launches OR unveils OR "new collection" OR "limited edition" OR "drops") (blush OR lipstick OR "lip gloss" OR mascara OR fragrance OR handbag OR bag OR sneaker OR sneakers OR watch OR sunglasses OR "nail polish" OR earrings OR necklace)';
const arts = await gdelt({ query: `${q} sourcelang:english`, mode: "artlist", maxrecords: "250", timespan: "7d", sort: "datedesc" });
const list = Array.isArray(arts?.articles) ? arts.articles : [];
console.log(`  articles: ${list.length}${list.length ? "" : ` ${JSON.stringify(arts)?.slice(0, 160)}`}`);
const NOUN = /\b(blush|lipstick|lip gloss|lip oil|mascara|fragrance|perfume|handbag|bag|tote|sneakers?|watch|sunglasses|nail polish|earrings|necklace|bracelet|boots?|loafers?|clutch|highlighter|bronzer|eyeshadow|palette|serum|cushion)\b/i;
const counts = new Map();
for (const a of list) {
  const t = String(a.title || "").toLowerCase();
  const m = t.match(new RegExp(`((?:[a-z-]+ ){0,2})${NOUN.source}`, "i"));
  if (m) { const k = m[0].trim().replace(/\s+/g, " "); counts.set(k, (counts.get(k) || 0) + 1); }
}
const top = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 30);
console.log(`  product phrases in titles (top 30): ${top.map(([k, n]) => `${k}×${n}`).join(" | ")}`);

console.log("== Google's box after a house's name (US) ==");
const open = await boxDoor(globalThis.fetch);
console.log(`  door open: ${open}`);
if (open) {
  for (const h of (process.env.PROBE_HOUSES || "dior blush|dior new|chanel new|rare beauty new|charlotte tilbury new|ysl new|prada new|miu miu new").split("|")) {
    const s = await askBox(globalThis.fetch, h, { hl: "en", gl: "us" });
    console.log(`  "${h}": ${s === null ? "unread" : s.slice(0, 8).join(" | ")}`);
    await pause(400);
  }
}
