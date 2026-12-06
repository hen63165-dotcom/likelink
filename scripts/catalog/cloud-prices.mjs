#!/usr/bin/env node
// Store prices for the products only the cloud lists (6.12). The daily sync reads the catalog copy
// (public/snapshot/kv.json) and push-prices.mjs sends those prices to the cloud, so a product added in the cloud and
// absent from the copy never got a store price: the first real run of the official price check (6.12) read ten such
// products, and the site's product page told search engines ₪35.54 for one the store sold at ₪45.59 that day.
//
// This step closes that gap with the same rules and the same server door as push-prices.mjs:
//   • the cloud's approved products that the copy does not carry, with an AliExpress link (the site's own /r
//     forwarder is unwrapped to the link inside it, never fetched; api/price-watch.mjs storeLinkOf);
//   • the store's own answer (aliexpress.affiliate.productdetail.get, shekels, shipping to Israel, 20 items a request);
//     a refused request stops the step before anything is sent; an item the store does not return is named;
//   • only the price fields (price, the store's original price when higher, currency, priceFrom, priceSource,
//     priceCheckedAt) — never a title, a link, a photo, an owner or a status;
//   • POST /api/store?mode=media-pipeline&op=catalog-prices, which accepts only newer AliExpress-API checks of
//     products it already has, keeps the previous values and reads the write back (src/lib/cloud/catalogPrices.js).
//
//   node scripts/catalog/cloud-prices.mjs            # report only: reads, prints what it would send, sends nothing
//   node scripts/catalog/cloud-prices.mjs --write    # sends (needs AUTOPILOT_SECRET)
import { appendFileSync, readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { aeCall, aeEnv, aeStatus, aliexpressItemFromLink } from "../../api/_utils/aliexpressAffiliate.mjs";
import { productItemId, storeLinkOf } from "../../api/price-watch.mjs";
import { storeFacts } from "../../src/lib/growth/deals.js";
import { loadLiveKeys } from "./live-catalog.mjs";
import { batchFailed } from "./push-prices.mjs";

export const STORE_BATCH = 20;
const SEND_BATCH = 200;
const COPY = new URL("../../public/snapshot/kv.json", import.meta.url);

/** The cloud's approved products the catalog copy does not carry, that open an AliExpress item (pure). */
export function cloudOnly(cloudProducts = [], copyProducts = []) {
  const inCopy = new Set((Array.isArray(copyProducts) ? copyProducts : []).map((p) => String(p?.id || "")));
  return (Array.isArray(cloudProducts) ? cloudProducts : []).filter((p) =>
    p && p.status === "approved" && !inCopy.has(String(p.id || "")) && (storeLinkOf(p) || productItemId(p)));
}

/** One update row per product the store returned in shekels, and the ones it did not (pure). Price fields only. */
export function priceRows(products = [], itemOf = new Map(), found = new Map(), now = Date.now()) {
  const rows = [];
  const missing = [];
  for (const p of products) {
    const item = itemOf.get(p.id) || "";
    const facts = item ? storeFacts(found.get(item) || {}, now) : null;
    if (!facts) { missing.push({ id: p.id, item: item || null, reason: item ? "store_not_returned" : "no_item_number" }); continue; }
    rows.push({
      id: p.id,
      price: facts.price,
      ...(facts.originalPrice != null ? { originalPrice: facts.originalPrice } : {}),
      currency: "ILS",
      priceFrom: facts.priceFrom === true,
      priceSource: "aliexpress_api",
      priceCheckedAt: facts.priceCheckedAt,
    });
  }
  return { rows, missing };
}

/** Read, price and (with write) send. Never throws for a network fault; the outcome says what happened. */
export async function run({
  env: rawEnv = process.env, write = false, now = Date.now(), fetchImpl = globalThis.fetch,
  live = null, copy = null, api = String(rawEnv.LIKELINK_API || "https://likelink2.vercel.app").replace(/\/+$/, ""),
} = {}) {
  const env = aeEnv(rawEnv);
  const st = aeStatus(env);
  if (!st.configured) return { outcome: "REQUIRES_CONNECTION", missing: st.missing };
  const cloud = live || (await loadLiveKeys({ fetchImpl, env: rawEnv, cacheFile: null, preview: false }));
  if (!cloud?.ok) return { outcome: "CLOUD_UNREAD", reason: cloud?.reason || "unknown" };
  const copyDoc = copy || JSON.parse(readFileSync(COPY, "utf8"));
  const products = cloudOnly(cloud.keys["marketplace:products"], copyDoc?.keys?.["marketplace:products"]);

  const itemOf = new Map();
  for (const p of products) {
    const id = productItemId(p) || (await aliexpressItemFromLink(storeLinkOf(p), fetchImpl));
    if (id) itemOf.set(p.id, id);
  }
  const unique = [...new Set(itemOf.values())];
  const found = new Map();
  for (let i = 0; i < unique.length; i += STORE_BATCH) {
    let result = null;
    try {
      const json = await aeCall("aliexpress.affiliate.productdetail.get", {
        product_ids: unique.slice(i, i + STORE_BATCH).join(","), target_currency: "ILS", target_language: "HE", country: "IL", tracking_id: env.ALIEXPRESS_TRACKING_ID,
      }, { env, now, fetchImpl });
      result = json?.aliexpress_affiliate_productdetail_get_response?.resp_result || null;
    } catch { result = null; }
    const code = result ? Number(result.resp_code) : 0;
    // 405 is the store's "none of these": an empty batch. Anything else stops the step before anything is sent.
    if (code !== 200 && code !== 405) return { outcome: "PROVIDER_ERROR", code: result?.resp_code ?? null, products: products.length };
    const list = result?.result?.products?.product;
    for (const x of Array.isArray(list) ? list : list ? [list] : []) found.set(String(x?.product_id), x);
  }

  const { rows, missing } = priceRows(products, itemOf, found, now);
  const base = { products: products.length, batches: Math.ceil(unique.length / STORE_BATCH), rows: rows.length, missing };
  if (!write) return { outcome: "REPORT", ...base, would: rows };
  if (!rows.length) return { outcome: "OK", ...base, applied: [], refused: [] };
  const secret = rawEnv.AUTOPILOT_SECRET || "";
  if (!secret) return { outcome: "REQUIRES_CONNECTION", missing: ["AUTOPILOT_SECRET"], ...base };

  const applied = [];
  const refused = [];
  let failed = false;
  for (let i = 0; i < rows.length; i += SEND_BATCH) {
    let status = 0;
    let json = null;
    try {
      const res = await fetchImpl(`${api}/api/store?mode=media-pipeline&op=catalog-prices`, {
        method: "POST",
        headers: { Authorization: `Bearer ${secret}`, Origin: api, "content-type": "application/json" },
        body: JSON.stringify({ products: rows.slice(i, i + SEND_BATCH) }),
        signal: AbortSignal.timeout(60_000),
      });
      status = res.status;
      json = await res.json().catch(() => null);
    } catch { status = 0; }
    applied.push(...(json?.applied || []));
    refused.push(...(json?.refused || []));
    if (batchFailed(status, json)) failed = true;
  }
  return { outcome: failed ? "SEND_FAILED" : "OK", ...base, applied, refused };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const r = await run({ write: process.argv.includes("--write") }).catch((e) => ({ outcome: "FAILED", error: String(e?.message || e).slice(0, 200) }));
  const line = (l) => { console.log(l); if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${l}\n`); };
  line(`## Store prices → cloud-only products: ${r.outcome}`);
  if (r.products != null) line(`${r.products} product(s) only the cloud lists · ${r.rows} priced by the store · ${r.missing?.length || 0} not priced`);
  for (const a of r.applied || []) line(`- ${a.id}: ₪${a.from?.price ?? "—"} → ₪${a.to?.price} (${a.to?.priceCheckedAt})`);
  for (const w of r.would || []) line(`- ${w.id}: would send ₪${w.price}`);
  for (const x of r.refused || []) line(`- ${x.id}: not applied (${x.error})`);
  for (const m of r.missing || []) line(`- ${m.id}: ${m.reason}`);
  if (r.outcome === "REQUIRES_CONNECTION") line(`::notice::missing: ${(r.missing || []).join(", ")}`);
  if (["FAILED", "PROVIDER_ERROR", "SEND_FAILED", "CLOUD_UNREAD"].includes(r.outcome)) process.exitCode = 1;
}
