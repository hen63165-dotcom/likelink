// Store prices for the products only the cloud lists (scripts/catalog/cloud-prices.mjs, 6.12). The daily sync priced
// the catalog copy only; ten cloud-only products kept a catalog price (one said ₪35.54 where the store said ₪45.59).
// Pure; no network.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cloudOnly, priceRows, run, STORE_BATCH } from "../scripts/catalog/cloud-prices.mjs";

const NOW = Date.parse("2026-12-06T15:30:00Z");
const env = { ALIEXPRESS_APP_KEY: "552322", ALIEXPRESS_APP_SECRET: "secret", ALIEXPRESS_TRACKING_ID: "likelink", AUTOPILOT_SECRET: "machine" };
const wrapped = (n) => `https://likelink2.vercel.app/r?u=${encodeURIComponent(`https://s.click.aliexpress.com/e/_c${n}`)}&ref=trk-noa`;
const itemOf = (n) => `100500900000${String(n).padStart(4, "0")}`;

function world({ storeCode = 200, missing = new Set() } = {}) {
  const asked = [];
  const sent = [];
  const fetchImpl = async (url, init = {}) => {
    const u = String(url);
    assert.ok(!u.startsWith("https://likelink2.vercel.app/r"), "the site's own forwarder is never fetched");
    if (u.startsWith("https://s.click.aliexpress.com/e/_c")) {
      const n = Number(u.slice("https://s.click.aliexpress.com/e/_c".length));
      return { headers: { get: (h) => (h === "location" ? `https://www.aliexpress.com/item/${itemOf(n)}.html` : null) }, text: async () => "" };
    }
    if (u.includes("op=catalog-prices")) {
      const body = JSON.parse(init.body);
      sent.push(body);
      return { status: 200, json: async () => ({ ok: true, applied: body.products.map((r) => ({ id: r.id, from: { price: 1 }, to: { price: r.price, priceCheckedAt: r.priceCheckedAt } })), refused: [], proof: { status: "VERIFIED" } }) };
    }
    if (init.method === "POST") {
      const ids = new URLSearchParams(String(init.body)).get("product_ids").split(",");
      asked.push(ids);
      const product = storeCode === 200 ? ids.filter((id) => !missing.has(id)).map((id) => ({ product_id: id, target_sale_price: "45.59", target_sale_price_currency: "ILS", target_original_price: "60" })) : [];
      return { ok: true, status: 200, json: async () => ({ aliexpress_affiliate_productdetail_get_response: { resp_result: { resp_code: storeCode, resp_msg: "", result: { products: { product } } } } }) };
    }
    throw new Error(`unexpected ${u}`);
  };
  return { fetchImpl, asked, sent };
}

const cloudRows = [
  ...Array.from({ length: 25 }, (_, n) => ({ id: `c${n}`, status: "approved", title: `t${n}`, price: 35.54, affiliateUrl: wrapped(n) })),
  { id: "in-copy", status: "approved", affiliateUrl: wrapped(99) },
  { id: "archived", status: "archived", affiliateUrl: wrapped(98) },
  { id: "other-store", status: "approved", affiliateUrl: "https://example.com/p/1" },
];
const live = { ok: true, keys: { "marketplace:products": cloudRows } };
const copy = { keys: { "marketplace:products": [{ id: "in-copy" }] } };

test("only the cloud's approved AliExpress products the copy does not carry", () => {
  const ids = cloudOnly(cloudRows, copy.keys["marketplace:products"]).map((p) => p.id);
  assert.equal(ids.length, 25);
  assert.ok(!ids.includes("in-copy") && !ids.includes("archived") && !ids.includes("other-store"));
});

test("price rows carry the price fields only, and name every product the store did not price", () => {
  const items = new Map([["a", "1"], ["b", "2"], ["c", ""]]);
  const found = new Map([["1", { product_id: "1", target_sale_price: "45.59", target_sale_price_currency: "ILS" }], ["2", { product_id: "2", target_sale_price: "9", target_sale_price_currency: "USD" }]]);
  const { rows, missing } = priceRows([{ id: "a" }, { id: "b" }, { id: "c" }], items, found, NOW);
  assert.deepEqual(rows, [{ id: "a", price: 45.59, currency: "ILS", priceFrom: true, priceSource: "aliexpress_api", priceCheckedAt: new Date(NOW).toISOString() }]);
  assert.deepEqual(missing, [{ id: "b", item: "2", reason: "store_not_returned" }, { id: "c", item: null, reason: "no_item_number" }]);
});

test("a report run reads the store in batches of 20 and sends nothing", async () => {
  const w = world();
  const r = await run({ env, write: false, now: NOW, fetchImpl: w.fetchImpl, live, copy });
  assert.equal(r.outcome, "REPORT");
  assert.equal(STORE_BATCH, 20);
  assert.ok(w.asked.every((ids) => ids.length <= 20));
  assert.equal(w.asked.flat().length, 25);
  assert.equal(w.sent.length, 0, "nothing sent without --write");
  assert.equal(r.would.length, 25);
});

test("a write run sends the price fields through the server's price door, never a title, link or photo", async () => {
  const w = world({ missing: new Set([itemOf(3)]) });
  const r = await run({ env, write: true, now: NOW, fetchImpl: w.fetchImpl, live, copy });
  assert.equal(r.outcome, "OK");
  const rows = w.sent.flatMap((b) => b.products);
  assert.equal(rows.length, 24);
  for (const row of rows) assert.deepEqual(Object.keys(row).sort(), ["currency", "id", "originalPrice", "price", "priceCheckedAt", "priceFrom", "priceSource"]);
  assert.deepEqual(r.missing, [{ id: "c3", item: itemOf(3), reason: "store_not_returned" }]);
});

test("a refused store request stops the step before anything is sent; a missing connection is named", async () => {
  const w = world({ storeCode: 402 });
  const r = await run({ env, write: true, now: NOW, fetchImpl: w.fetchImpl, live, copy });
  assert.equal(r.outcome, "PROVIDER_ERROR");
  assert.equal(w.sent.length, 0);
  assert.equal((await run({ env: {}, live, copy })).outcome, "REQUIRES_CONNECTION");
  assert.equal((await run({ env, live: { ok: false, reason: "timeout" }, copy })).outcome, "CLOUD_UNREAD");
});

test("the daily catalog sync runs it after the copy's prices", () => {
  const wf = readFileSync(new URL("../.github/workflows/catalog-sync.yml", import.meta.url), "utf8");
  assert.match(wf, /node scripts\/catalog\/cloud-prices\.mjs \$WRITE/);
  assert.ok(wf.indexOf("cloud-prices.mjs $WRITE") > wf.indexOf("push-prices.mjs"), "after the copy's prices");
});
