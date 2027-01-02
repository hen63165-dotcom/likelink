#!/usr/bin/env node
// 🟢 The morning's open list (radar-v3/lib/openList.js): runs after the morning reading.
//   node scripts/radar-v3/open-list.mjs <radar state dir> <out dir> [previous open-list.json]
// Reads the radar's state READ ONLY (fresh.json: the new-listings pool; items.json: the daily order readings),
// reads each candidate's market the radar's own way (the hunter's measureName: the store's similar listings for
// the name and Google's US suggestions, after the suggestion host's robots.txt), asks the store once for the
// chosen ones' Hebrew titles, and writes <out dir>/open-list.json. Prints counts only. Writes nothing back.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { aeCall, aeEnv } from "../../api/_utils/aliexpressAffiliate.mjs";
import { measureName } from "./run.mjs";
import { OPEN_LIST, NICHES, EXCLUDE, candidates, chooseOpen, outcomesOf, withToday } from "../../radar-v3/lib/openList.js";
import { identityRefusalStrict } from "../../src/lib/growth/storeGate.js";
import { isNonProductListing } from "../../src/lib/growth/openListEligibility.js";

const [stateDir = "state", outDir = "out", prevPath] = process.argv.slice(2);
const readJson = (p, d) => { try { return existsSync(p) ? JSON.parse(readFileSync(p, "utf8")) : d; } catch { return d; } };
const list = (x) => (Array.isArray(x) ? x : x ? [x] : []);
const UA = "LikeLink2-radar/1.0 (+https://likelink2.vercel.app/radar)";
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

const pool = readJson(join(stateDir, "fresh.json"), {});
const items = readJson(join(stateDir, "items.json"), {});
const prev = prevPath ? readJson(prevPath, {}) : {};
const today = Object.values(items).map((s) => (Array.isArray(s) ? s.at(-1)?.[0] : null)).filter(Boolean).sort().pop() || null;
if (!today) { console.log("open list: the radar's readings are missing; nothing written"); process.exit(0); }

const e = aeEnv(process.env);
const store = Boolean(e.ALIEXPRESS_APP_KEY && e.ALIEXPRESS_APP_SECRET);
let suggest = false;
try {
  const r = await fetch("https://suggestqueries.google.com/robots.txt", { headers: { "user-agent": UA }, signal: AbortSignal.timeout(12_000) });
  const text = r.status === 200 ? await r.text() : "";
  suggest = r.status === 404 || (r.status === 200 && !/^\s*disallow:\s*\/complete\/search/im.test(text));
} catch { suggest = false; }

const cands = candidates(pool, items, today);
const readings = {};
const started = Date.now();
for (const c of cands.slice(0, OPEN_LIST.read)) {
  if (!store || !suggest || Date.now() - started > 8 * 60_000) break;
  const m = await measureName(c.phrase, { e, suggest: true, fetchImpl: fetch });
  readings[c.id] = m.check;
  await pause(300);
}
const { tally, open } = chooseOpen(cands, readings);

// The chosen ones' Hebrew titles (the store's own translation), one call per 20; a title the identity check refuses
// in Hebrew keeps the item out (a brand can show only in translation).
if (store && open.length) {
  for (let i = 0; i < open.length; i += 20) {
    try {
      const res = await aeCall("aliexpress.affiliate.productdetail.get", { product_ids: open.slice(i, i + 20).map((o) => o.id).join(","), target_currency: "ILS", target_language: "HE", country: "IL", tracking_id: e.ALIEXPRESS_TRACKING_ID }, { env: e, now: Date.now() });
      const rr = res?.aliexpress_affiliate_productdetail_get_response?.resp_result;
      for (const p of list(rr?.result?.products?.product)) {
        const o = open.find((x) => x.id === String(p?.product_id || ""));
        const he = String(p?.product_title || "").replace(/\s+/g, " ").trim();
        if (o && he) o.titleHe = he.slice(0, 120);
        // The store's own facts from the same answer (no extra call): its positive-feedback share, said as the store
        // gives it (a percentage, never turned into stars), and the store's id (an identifier, never a brand claim).
        const rate = Number(String(p?.evaluate_rate ?? "").replace("%", ""));
        if (o && Number.isFinite(rate) && rate > 0 && rate <= 100) o.rate = rate;
        if (o && /^\d{3,20}$/.test(String(p?.shop_id ?? ""))) o.shop = String(p.shop_id);
      }
      if (Number(rr?.resp_code) !== 200) console.log(`open list: Hebrew titles answered ${rr?.resp_code ?? "nothing"}`);
    } catch (err) { console.log(`open list: Hebrew titles unread (${String(err.message).slice(0, 60)})`); }
  }
}
const excludedNonProduct = open.filter(isNonProductListing).length;
const shown = open.filter((o) => !isNonProductListing(o) && (!o.titleHe || (!identityRefusalStrict(o.titleHe) && !EXCLUDE.test(o.titleHe))));

const history = withToday(prev.history || [], today, shown);
const outcomes = outcomesOf(history.slice(1), items, today);
const doc = {
  v: OPEN_LIST.v, d: today, at: new Date().toISOString(),
  rules: { minWeekPct: OPEN_LIST.minWeekPct, maxSimilar: 2000, markup: OPEN_LIST.markup, grewPct: OPEN_LIST.grewPct, outcomeDays: OPEN_LIST.outcomeDays },
  niches: Object.fromEntries(Object.entries(NICHES).map(([k, n]) => [k, n.he])),
  rising: cands.length, ...tally, shown: shown.length, excludedNonProduct,
  open: shown.map(({ phrase, ...o }) => o),
  history, outcomes,
};
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, "open-list.json"), JSON.stringify(doc));
console.log(`open list ${today}: ${cands.length} rising listings, read ${tally.read} (store ${store ? "yes" : "no keys"}, suggestions ${suggest ? "open" : "closed"}) · saturated ${tally.saturated} · buzz ${tally.buzz} · unread ${tally.unread} · open ${tally.open} · shown ${shown.length}`);
const per = {}; for (const o of open) per[o.niche] = (per[o.niche] || 0) + 1;
console.log(`open list Hebrew titles: ${open.filter((o) => o.titleHe).length} of ${open.length} · niches before the Hebrew check: ${JSON.stringify(per)} · held back by the Hebrew title: ${open.length - shown.length}`);
// The trial (radar-v3/open-list-mode.json `publish: false`): the list is printed in the run's log for the owner's
// look by eye and kept for its outcomes, and nothing reaches the site until she switches it on.
const mode = readJson(join(process.cwd(), "radar-v3", "open-list-mode.json"), {});
const publish = mode.publish === true && process.env.GITHUB_REF === "refs/heads/main";
if (publish) writeFileSync(join(outDir, "publish.ok"), "1");
console.log(`open list: ${publish ? "published" : "trial: printed here, kept off the site"}`);
if (!publish) for (const o of shown) console.log(`  ${o.niche} · +${o.weekPct}%/wk · ${o.orders} orders · ${o.listings} similar · ₪${o.cost} → ₪${o.sale} · ${o.titleHe || o.title} · https://www.aliexpress.com/item/${o.id}.html`);
for (const o of outcomes.slice(0, 7)) console.log(`open list of ${o.d}: read ${o.read} of ${o.rows.length} on ${o.due}, grew +${OPEN_LIST.grewPct}%: ${o.grew}`);
