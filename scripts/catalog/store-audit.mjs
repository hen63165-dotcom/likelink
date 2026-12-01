#!/usr/bin/env node
// 🔎 The store audit (the owner, 1.12: "check again and again, 100%, that nothing saturated is on the site, in any
// form"). Read only. For every product the public site lists (the catalog copy plus the live cloud rows, the same
// merge the build uses), the store's gate without the momentum part, which needs a history this run does not have:
// the store's own English title and 30-day orders (productdetail.get, 20 a request), brand / maker's brand / model,
// unlisted kind, copy claim, 5,000+ orders a month, and the market read the radar makes — the store's listings for
// the item's own most specific name and Google's US suggestions for it. One JSON line per product and a summary;
// nothing is written anywhere but the runner.
import { readFileSync, writeFileSync } from "node:fs";
import { aeCall, aeEnv } from "../../api/_utils/aliexpressAffiliate.mjs";
import { loadLiveKeys, mergeCatalog } from "./live-catalog.mjs";
import { orderCount } from "../../src/lib/growth/deals.js";
import { SUGGEST_HOST, SUGGEST_PATH, parseSuggest, robotsAllows, suggestUrl } from "../../src/lib/growth/israelGap.js";
import { identityRefusal, marketPhrase, marketPool, marketVerdict, tally } from "../../src/lib/growth/storeGate.js";

const UA = "LikeLink2-radar/1.0 (+https://likelink2.vercel.app/radar)";
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const env = aeEnv(process.env);

const snapshot = JSON.parse(readFileSync("public/snapshot/kv.json", "utf8"));
const live = await loadLiveKeys();
const merged = mergeCatalog(snapshot, live);
const products = (merged.doc?.keys?.["marketplace:products"] || []).filter((p) => p && p.status === "approved" && /^ae-\d+$/.test(String(p.id || "")));
console.error(`listed AliExpress products: ${products.length} (live cloud ${live.ok ? "read" : `unread: ${live.reason}`})`);

const facts = new Map();
const ids = products.map((p) => p.id.slice(3));
for (let i = 0; i < ids.length; i += 20) {
  try {
    const res = await aeCall("aliexpress.affiliate.productdetail.get", { product_ids: ids.slice(i, i + 20).join(","), target_currency: "ILS", target_language: "EN", country: "IL", tracking_id: env.ALIEXPRESS_TRACKING_ID }, { env });
    const rr = res?.aliexpress_affiliate_productdetail_get_response?.resp_result;
    for (const x of rr?.result?.products?.product || []) facts.set(String(x.product_id), { title: String(x.product_title || ""), orders: orderCount(x) });
  } catch { /* unread stays unread */ }
  await pause(300);
}

let canSuggest = false;
try {
  const res = await fetch(`${SUGGEST_HOST}/robots.txt`, { headers: { "user-agent": UA }, redirect: "manual", signal: AbortSignal.timeout(12_000) });
  const text = await res.text();
  canSuggest = !(res.status === 200 && /^\s*<(?:!doctype\s+html|html)[\s>]/i.test(text)) && robotsAllows(res.status, text, SUGGEST_PATH);
} catch { canSuggest = false; }

// The pool the market check names a product against: the listed titles and, when the shelf ran first, every title
// its look searches read (AUDIT_POOL).
let extra = [];
try { extra = JSON.parse(readFileSync(process.env.AUDIT_POOL || "", "utf8")).pool || []; } catch { extra = []; }
const pool = marketPool([...extra, ...[...facts.values()].map((f) => f.title)]);
const rows = [];
for (const p of products) {
  const id = p.id.slice(3);
  const f = facts.get(id);
  if (!f) { rows.push({ id: p.id, he: String(p.title || "").slice(0, 60), state: "UNREAD", reason: "store_not_returned" }); continue; }
  const who = identityRefusal(f.title);
  if (who) { rows.push({ id: p.id, he: String(p.title || "").slice(0, 60), en: f.title.slice(0, 80), orders: f.orders, state: "REFUSED", reason: who }); continue; }
  const phrase = marketPhrase(f.title, pool);
  let similar = null;
  let suggestions = null;
  if (phrase && !(Number(f.orders) >= 5000)) {
    try {
      const res = await aeCall("aliexpress.affiliate.product.query", { keywords: phrase, tracking_id: env.ALIEXPRESS_TRACKING_ID, target_currency: "ILS", target_language: "EN", ship_to_country: "IL", page_size: "1" }, { env });
      const rr = res?.aliexpress_affiliate_product_query_response?.resp_result;
      if (Number(rr?.resp_code) === 200) similar = Number(rr.result?.total_record_count);
    } catch { similar = null; }
    if (canSuggest) {
      try {
        const res = await fetch(suggestUrl(phrase, { hl: "en", gl: "us" }), { headers: { "user-agent": UA }, signal: AbortSignal.timeout(12_000) });
        suggestions = res.status === 200 ? parseSuggest(await res.text()) : null;
      } catch { suggestions = null; }
    }
    await pause(300);
  }
  const mv = marketVerdict({ orders: f.orders, phrase, similar: Number.isFinite(similar) ? similar : null, suggestions });
  rows.push({ id: p.id, he: String(p.title || "").slice(0, 60), en: f.title.slice(0, 80), orders: f.orders, state: mv.state, reason: mv.reason, phrase: mv.phrase || phrase, similar: mv.similar ?? null, buzz: mv.buzz || [] });
}
const summary = { listed: products.length, read: facts.size, suggestions: canSuggest ? "read" : "closed_or_unread", states: tally(rows.map((r) => ({ ok: r.state === "OPEN", reason: r.reason || r.state }))) };
writeFileSync(process.env.AUDIT_OUT || "store-audit.json", JSON.stringify({ at: new Date().toISOString(), summary, rows }, null, 1));
console.log(JSON.stringify(summary));
