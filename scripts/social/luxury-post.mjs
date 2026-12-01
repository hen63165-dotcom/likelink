#!/usr/bin/env node
// 📣 The morning's social post, or none (the owner, 30.11: "silence is 100x better than 'עוד שקט'").
// Reads the radar's records, asks the gate (src/lib/social/postGate.js planPost) and, only when there is a
// verified, visual thing to show, renders its two frames (scripts/social/render-post.mjs) and writes the
// caption. A quiet day writes nothing at all and says so in one line. Publishing stays with the owner's
// approval (the Instagram connector), and the publisher appends the post to marketing/social/history.json
// after it is read back, so the next morning never repeats its template, headline or product.
//
//   node scripts/social/luxury-post.mjs --board board.json [--locked true] [--evidence evidence.json]
//        [--anchors anchors.json] [--catalog public/snapshot/kv.json] [--history marketing/social/history.json]
//        [--today YYYY-MM-DD] --out <dir>
import { createRequire } from "node:module";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { planPost } from "../../src/lib/social/postGate.js";
import { dealVerdict, honestTally } from "../../src/lib/growth/realDeal.js";
import { imageCandidates } from "../../src/lib/v2/editorial.js";
import { PHOTO_PICKS } from "../../src/lib/v2/photoPicks.js";

const PRICES = "https://hen63165-dotcom.github.io/likelink/radar/prices";
const israelDay = (now = Date.now()) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem" }).format(new Date(now));
const readJson = (p) => { try { return p && existsSync(p) ? JSON.parse(readFileSync(p, "utf8")) : null; } catch { return null; } };

/** The day's measured deals on the shop's HOT products, from the public price ledger (one shard per item). */
export async function dealsFor(products = [], hotIds = [], today, { fetchJson }) {
  const hot = new Set(hotIds.map(String));
  const out = [];
  const shards = new Map();
  for (const p of products) {
    const id = (String(p?.id || "").match(/^ae-(\d{10,20})$/) || [])[1];
    if (!id || !hot.has(String(p.id))) continue;
    const k = id.slice(-2);
    if (!shards.has(k)) shards.set(k, await fetchJson(`${PRICES}/${k}.json`).catch(() => null));
    const series = shards.get(k)?.[id];
    if (!series) continue;
    // The clearest store photo first (the photo picks of scripts/media/studio-look, then the store's own).
    const hero = imageCandidates(p).find((u) => /^https:/.test(u)) || p.image;
    out.push({ product: { ...p, heroImage: hero, photoPicked: Boolean(PHOTO_PICKS[p.id]) && hero === PHOTO_PICKS[p.id] }, verdict: dealVerdict(series, { today }) });
  }
  return out;
}

/** The shop's products the radar keeps today (board.site.keep: all 8 criteria, hot now and rising among them; hotGate.js). */
export function hotIdsOf(board) {
  return [...new Set((Array.isArray(board?.site?.keep) ? board.site.keep : []).map((x) => String(x?.id || "")).filter(Boolean))];
}

export async function morning({ board, locked = true, evidence = null, anchors = [], catalog = [], history = [], today = israelDay(), fetchJson, priceIndex = null } = {}) {
  const hot = hotIdsOf(board);
  const deals = await dealsFor(catalog, hot, today, { fetchJson });
  const tally = priceIndex?.tally || null;
  return planPost({ board, locked, evidence, anchors, deals, hot, tally, today, history });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const arg = (k, d = null) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
  const out = arg("out", "social-out");
  const board = readJson(arg("board"));
  const kv = readJson(arg("catalog", "public/snapshot/kv.json"));
  const fetchJson = async (u) => { const r = await fetch(u, { signal: AbortSignal.timeout(20_000) }); if (!r.ok) throw new Error(`http_${r.status}`); return r.json(); };
  const plan = await morning({
    board,
    locked: arg("locked", "true") !== "false",
    evidence: readJson(arg("evidence")),
    anchors: readJson(arg("anchors"))?.list || board?.anchors?.list || [],
    catalog: kv?.keys?.["marketplace:products"] || [],
    history: readJson(arg("history", "marketing/social/history.json"))?.posts || [],
    today: arg("today", israelDay()),
    fetchJson,
    priceIndex: await fetchJson(`${PRICES}/index.json`).catch(() => null),
  });
  if (!plan.publish) {
    // The hard kill: a quiet day (or a day whose only candidates repeat yesterday) produces no file at all.
    console.log(`social: nothing to publish today (${plan.reason})`);
    process.exit(0);
  }
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, "post.json"), JSON.stringify(plan.post, null, 1));
  writeFileSync(join(out, "caption.txt"), `${plan.post.caption}\n`);
  const { renderPost } = await import("./render-post.mjs");
  const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || "playwright");
  const r = await renderPost(plan.post, { out, chromium });
  console.log(`social: ${plan.post.template} · ${plan.post.head} · frames ${r.ok ? "passed" : `failed ${JSON.stringify(r.frames || r.fails)}`}`);
  process.exit(r.ok ? 0 : 1);
}

export { honestTally };
