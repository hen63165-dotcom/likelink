#!/usr/bin/env node
// 👀 Previews of the luxury templates for the owner's eye, before anything goes to Instagram (the owner, 30.11:
// "render and capture actual preview images (9:16 Reels cover & 4:5 feed) so I can inspect them before
// anything goes live"). Runs on a GitHub runner (the store's photo hosts answer there). Nothing is posted.
//   · The real-deal frames use today's real records: the shop's products, the public price ledger, the day's
//     honest-sale tally. The one check a preview skips is "the radar keeps it HOT" (that list is behind the
//     radar's lock); the frame says "תצוגה מקדימה".
//   · The reveal and find frames: no graded hit exists yet (the first grades are due 4.12) and new finds stay
//     sealed behind the lock, so these use a real product photo with sample numbers and say so on the frame
//     ("דוגמה לתבנית · נתוני דוגמה"). A preview flag is never set by planPost: such a frame is never published.
//   · Today's real board through the real gate: on a quiet day it prints that nothing is published.
//
//   FONTS=<@fontsource dir> node scripts/social/preview.mjs <board-public.json> <outdir>
import { createRequire } from "node:module";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { candidates, captionOf, pickPost, planPost } from "../../src/lib/social/postGate.js";
import { dealVerdict } from "../../src/lib/growth/realDeal.js";
import { imageCandidates } from "../../src/lib/v2/editorial.js";
import { renderPost } from "./render-post.mjs";

const PRICES = "https://hen63165-dotcom.github.io/likelink/radar/prices";
const fetchJson = async (u) => { const r = await fetch(u, { signal: AbortSignal.timeout(20_000) }); if (!r.ok) throw new Error(`http_${r.status} ${u}`); return r.json(); };
const israelDay = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem" }).format(new Date());

const [boardPath, out = "social-preview"] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || "playwright");
const today = process.env.TODAY || israelDay();
const board = JSON.parse(readFileSync(boardPath, "utf8"));
const products = (JSON.parse(readFileSync("public/snapshot/kv.json", "utf8")).keys["marketplace:products"] || []).filter((p) => p.status === "approved" && /^ae-\d{10,20}$/.test(String(p.id)));
const index = await fetchJson(`${PRICES}/index.json`).catch(() => null);
const report = { today, quiet: null, previews: [] };

// 1. The real gate on today's real public board: what would be published this morning.
const real = planPost({ board, locked: board.teaser === true, evidence: await fetchJson("https://hen63165-dotcom.github.io/likelink/radar/evidence.json").catch(() => null), anchors: board.anchors?.list || [], deals: [], hot: [], tally: index?.tally, today, history: [] });
report.quiet = real.publish ? null : real.reason;
console.log(real.publish ? `today: ${real.post.template} would be prepared` : `today: nothing to publish (${real.reason})`);

// 2. Real deals on the shop's products today, from the public price ledger.
const shards = new Map();
const deals = [];
for (const p of products) {
  const id = p.id.slice(3);
  const k = id.slice(-2);
  if (!shards.has(k)) shards.set(k, await fetchJson(`${PRICES}/${k}.json`).catch(() => null));
  const s = shards.get(k)?.[id];
  if (!s) continue;
  const v = dealVerdict(s, { today: index?.tally?.d || today });
  if (v.state === "REAL_LOW" || v.state === "LOWER") deals.push({ product: { ...p, heroImage: imageCandidates(p).find((u) => /^https:/.test(u)) || p.image }, verdict: v });
}
const dealDay = index?.tally?.d || today;
const dealList = candidates({ deals, hot: deals.map((d) => d.product.id), tally: index?.tally, today: dealDay });
console.log(`real deals on the shop's products (${dealDay}): ${dealList.length}`);
const history = [];
const posts = [];
const rendered = async (post) => {
  const dir = join(out, post.name);
  const r = await renderPost(post, { out: dir, chromium });
  report.previews.push({ name: post.name, template: post.template, preview: post.preview, head: post.head, sub: post.sub, chip: post.chip, stamp: post.stamp, title: post.title, ok: r.ok, frames: r.frames || r.fails, printed: r.printed });
  if (r.ok && post.caption) writeFileSync(join(dir, "caption.txt"), `${post.caption}\n`);
  console.log(`${post.name}: ${post.template} · ${post.title} · ${r.ok ? "passed" : `failed ${JSON.stringify(r.frames || r.fails)}`}`);
  return r.ok;
};
// Two real deals, each in its own template and headline; a product whose photo carries printed words is skipped.
let pool = dealList;
while (posts.length < 2 && pool.length) {
  const p = pickPost(pool, history, dealDay);
  if (!p) break;
  pool = pool.filter((c) => c.id !== p.id);
  const post = { ...p, caption: captionOf(p), preview: "real", name: `deal-${p.layout}` };
  if (await rendered(post)) { posts.push(post); history.push({ at: dealDay, template: p.template, head: p.head, id: p.id }); }
}

// 3. Sample frames for the kinds with no public record yet, on real product photos (the first that passes).
const photoOf = (p) => imageCandidates(p).find((u) => /^https:/.test(u)) || p.image;
const sample = (kind, layout, head, sub, stamp, p) => ({ kind, layout, template: `${kind}.${layout}`, id: p.id, title: p.title, image: photoOf(p), head, sub, cta: "הקישור בביו", chip: null, stamp, disclosure: "#פרסומת · קישור שותפים", preview: "sample", name: `${kind}-${layout}`, facts: {} });
const spare = products.filter((p) => !posts.some((x) => x.id === p.id)).reverse();
for (const [kind, layout, head, sub, stamp] of [
  ["reveal", "editorial", "ננעל 7 ימים לפני הזינוק", "\u2066+117%\u2069 בהזמנות", "נחתם 20.11 · בלוק ביטקוין 976,711"],
  ["find", "gallery", "תפסנו אותו כשהעולם עוד שקט", "\u2066+64%\u2069 הזמנות בשבוע", "נחתם היום בביטקוין · הציון בפומבי ב־14.12"],
]) {
  for (let i = 0; i < 6 && spare.length; i++) if (await rendered(sample(kind, layout, head, sub, stamp, spare.shift()))) break;
}
writeFileSync(join(out, "report.json"), JSON.stringify(report, null, 1));
