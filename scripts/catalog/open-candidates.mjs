#!/usr/bin/env node
// 🌍 The shelf's candidates with no list of styles (the owner, 23.12: "widen it from 37 to no limit, with no style
// defined, that first… only what rises strongly").
//   node scripts/catalog/open-candidates.mjs <radar state dir> <candidates.json>
// Until now the shelf looked only inside 37 searches someone wrote by hand (look-candidates.mjs). This adds every
// listing the radar itself reads each morning — the new listings of every category in the store, with their daily
// order counts — and keeps those that rise now by the radar's own rule (itemMomentum HOT: +10% a week against a
// reading 3–14 days older, 300+ orders), the fastest first. The radar's state is opened READ ONLY, after its own
// run; nothing is written back and nothing of the radar changes.
// The fastest `OPEN.read` are read again at the store (one request per 20) for what the shelf's own checks need and
// the pool does not hold: the price with its currency (only a verified shekel price takes part), the gallery photos
// for the photo screen, and the satisfaction share (the same floor as the looks: ≥ 95%). An item the store does not
// return stays out; nothing is guessed. Their order series go into the document (`series`), so the shelf judges the
// rise from the radar's real readings and not from a first reading of its own. Prints counts only.
import { marketSignals } from "./deal-timing.mjs";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { aeCall, aeEnv } from "../../api/_utils/aliexpressAffiliate.mjs";
import { itemMomentum } from "../../src/lib/growth/radarOpportunity.js";
import { identityRefusal } from "../../src/lib/growth/storeGate.js";

// 23.12: the first open morning added a fan-merchandise card holder of a pop group under the name "necklace · pendant".
// A new candidate naming a group's or a star's fans (in the store's English or Hebrew words) is left out here, before
// it is read at the store. New candidates only: nothing already on the site is judged by this.
const FAN_MERCH = /\b(?:k-?pop|idols?|photo ?cards?|fan ?(?:club|merch|gift)s?|fans gifts?|lightstick|bias)\b|אוהדים|מעריצים|איידול|קיי.?פופ|כרטיסי תמונה/i;
export const fanMerch = (title) => FAN_MERCH.test(String(title || ""));
import { isSeasonal } from "../../src/lib/growth/freshRisers.js";
import { shekelPrice } from "../../src/lib/growth/shekelPrice.js";
import { HOT } from "../../src/lib/growth/radarOpportunity.js";

export const OPEN = Object.freeze({
  read: 200,       // the fastest risers read again at the store each morning (10 requests of 20)
  minPositive: 95, // the look candidates' own quality floor
});

const list = (x) => (Array.isArray(x) ? x : x ? [x] : []);

/** Pure: every pool listing read today that rises now, the fastest first. No style, no category list. */
export function risingPool(pool = {}, items = {}, today, { rules = HOT } = {}) {
  const out = [];
  for (const e of Object.values(pool || {})) {
    const id = String(e?.id || "");
    if (!/^\d{6,20}$/.test(id) || !e.title) continue;
    const series = items[id];
    if (!Array.isArray(series) || series.at(-1)?.[0] !== today) continue;
    const m = itemMomentum(series);
    if (m.state !== "HOT" || !(m.weekPct >= rules.risingWeek) || !(m.orders >= rules.minOrders)) continue;
    if (isSeasonal(e.title) || identityRefusal(e.title) || fanMerch(e.title)) continue;
    out.push({ id, title: e.title, category: String(e.category || "world"), weekPct: m.weekPct, orders: m.orders, series });
  }
  return out.sort((a, b) => b.weekPct - a.weekPct || a.orders - b.orders || (a.id < b.id ? -1 : 1));
}

/** Pure: one store answer turned into a shelf candidate, or null when a needed fact is missing. */
export function toCandidate(r = {}, p = {}, { rules = OPEN } = {}) {
  const sp = shekelPrice(p);
  const image = String(p.product_main_image_url || "");
  const positive = Number(String(p.evaluate_rate ?? "").replace("%", ""));
  if (!(sp.price > 0) || !/^https:\/\//.test(image.replace(/^\/\//, "https://"))) return null;
  if (!(Number.isFinite(positive) && positive >= rules.minPositive)) return null;
  const title = String(p.product_title || r.title || "").replace(/\s+/g, " ").trim().slice(0, 120);
  if (!title || identityRefusal(title) || fanMerch(title)) return null;
  return {
    look: `all-${r.category}`, he: null, id: r.id, source: "radar-pool", title, ...sp,
    orders: r.orders, positive, image, images: list(p.product_small_image_urls?.string).slice(0, 6),
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [stateDir = "state", outPath = "candidates.json"] = process.argv.slice(2);
  const readJson = (p, d) => { try { return existsSync(p) ? JSON.parse(readFileSync(p, "utf8")) : d; } catch { return d; } };
  const pool = readJson(join(stateDir, "fresh.json"), {});
  const items = readJson(join(stateDir, "items.json"), {});
  const doc = readJson(outPath, { picks: [], pool: [] });
  const today = Object.values(items).map((s) => (Array.isArray(s) ? s.at(-1)?.[0] : null)).filter(Boolean).sort().pop() || null;
  if (!today) { console.log("open candidates: the radar's readings are missing; the looks stay as they are"); process.exit(0); }
  const rising = risingPool(pool, items, today);
  const env = aeEnv(process.env);
  const have = new Set((doc.picks || []).map((c) => String(c.id)));
  const top = rising.filter((r) => !have.has(r.id)).slice(0, OPEN.read);
  const added = [];
  const series = { ...(doc.series || {}) };
  let unanswered = 0;
  for (let i = 0; i < top.length; i += 20) {
    const part = top.slice(i, i + 20);
    try {
      const res = await aeCall("aliexpress.affiliate.productdetail.get", { product_ids: part.map((r) => r.id).join(","), target_currency: "ILS", target_language: "EN", country: "IL", tracking_id: env.ALIEXPRESS_TRACKING_ID }, { env });
      const rr = res?.aliexpress_affiliate_productdetail_get_response?.resp_result;
      const byId = new Map(list(rr?.result?.products?.product).map((p) => [String(p?.product_id || ""), p]));
      for (const r of part) {
        const c = byId.has(r.id) ? toCandidate(r, byId.get(r.id)) : null;
        if (!c) { unanswered += 1; continue; }
        added.push(c);
        series[r.id] = r.series;
      }
    } catch (err) { unanswered += part.length; console.log(`open candidates: the store did not answer (${String(err.message || err).slice(0, 60)})`); }
  }
  const picks = [...(doc.picks || []), ...added];
  try {
    const signals = marketSignals(readJson(join(stateDir,"board.json"),null),readJson(join(stateDir,"awareness.json"),{}));
    let matched = 0;
    for (const p of picks) {
      delete p.timingSignal;
      if (signals.has(p.id)) { p.timingSignal = signals.get(p.id); matched++; }
    }
    console.log(`deal timing: ${signals.size} eligible listings, ${matched} candidate matches before market and price checks`);
  } catch { console.log("deal timing: skipped unreadable timing input"); }
  writeFileSync(outPath, JSON.stringify({ ...doc, picks, pool: [...(doc.pool || []), ...added.map((c) => c.title)], series, open: { day: today, pool: Object.keys(pool).length, rising: rising.length, read: top.length, added: added.length } }, null, 1));
  console.log(`open candidates ${today}: ${Object.keys(pool).length} listings in the radar's pool · ${rising.length} rising now · ${top.length} read at the store · ${added.length} added (${unanswered} left out: no shekel price, photo, 95% or answer) · ${new Set(added.map((c) => c.look)).size} categories`);
}
