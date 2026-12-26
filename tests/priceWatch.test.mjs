// The daily price check reads AliExpress prices through the owner's affiliate account (6.12). An outside audit found the
// daily run reporting "35 checked, every one ok:false": it read the store's product page, which answers servers with a
// slider check (never worked around). Now: the official API, 20 items a request, a named reason for every product it
// cannot read, and never a guessed price. Pure; no network.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { officialStorePrices, productItemId, storeLinkOf } from "../api/price-watch.mjs";

const env = { ALIEXPRESS_APP_KEY: "552322", ALIEXPRESS_APP_SECRET: "secret", ALIEXPRESS_TRACKING_ID: "likelink" };
const item = (id, over = {}) => ({ product_id: id, target_sale_price: "19.9", target_sale_price_currency: "ILS", ...over });

function fakeStore({ refuse = false, usd = new Set(), missing = new Set() } = {}) {
  const asked = [];
  const fetchImpl = async (url, init = {}) => {
    assert.ok(!/likelink2\.vercel\.app/.test(String(url)), "the site's own forwarder is never fetched");
    if (init.method === "POST") {
      const ids = new URLSearchParams(String(init.body)).get("product_ids").split(",");
      asked.push(ids);
      if (refuse) return { ok: true, status: 200, json: async () => ({ aliexpress_affiliate_productdetail_get_response: { resp_result: { resp_code: 402, resp_msg: "refused" } } }) };
      const product = ids.filter((id) => !missing.has(id)).map((id) => item(id, usd.has(id) ? { target_sale_price_currency: "USD" } : {}));
      return { ok: true, status: 200, json: async () => ({ aliexpress_affiliate_productdetail_get_response: { resp_result: { resp_code: 200, result: { products: { product } } } } }) };
    }
    // A tracked link: one request, the redirect read from Location only.
    return { headers: { get: (h) => (h === "location" ? "https://www.aliexpress.com/item/1005009999999999.html?spm=x" : null) }, text: async () => "" };
  };
  return { fetchImpl, asked };
}

test("the item number comes from the product's own fields or its store link", () => {
  assert.equal(productItemId({ aliexpressId: "1005004921269497" }), "1005004921269497");
  assert.equal(productItemId({ affiliateUrl: "https://www.aliexpress.com/item/1005004921269497.html" }), "1005004921269497");
  assert.equal(productItemId({ affiliateUrl: "https://example.com/p/1" }), "");
});

test("prices come from the store's API in batches of 20, with a reason for every product it cannot read", async () => {
  const pool = Array.from({ length: 45 }, (_, i) => ({ id: `p${i}`, affiliateUrl: `https://www.aliexpress.com/item/10050000000${String(i).padStart(5, "0")}.html` }));
  pool.push({ id: "tracked", affiliateUrl: "https://s.click.aliexpress.com/e/_abc" });
  pool.push({ id: "other-store", affiliateUrl: "https://example.com/p/1" });
  const usdId = productItemId(pool[1]);
  const goneId = productItemId(pool[2]);
  const { fetchImpl, asked } = fakeStore({ usd: new Set([usdId]), missing: new Set([goneId]) });
  const out = await officialStorePrices(pool, { env, fetchImpl, now: Date.parse("2026-12-06T03:10:00Z") });
  assert.ok(asked.every((ids) => ids.length <= 20), "at most 20 items a request");
  assert.equal(asked.flat().length, new Set(asked.flat()).size, "no item asked twice");
  assert.deepEqual(out.get("p0"), { price: 19.9, currency: "ILS" });
  assert.deepEqual(out.get("tracked"), { price: 19.9, currency: "ILS" }, "a tracked link resolves to its item");
  assert.deepEqual(out.get("p1"), { reason: "price_not_in_shekels" }, "a dollar price is never read as shekels");
  assert.deepEqual(out.get("p2"), { reason: "store_not_returned" });
  assert.equal(out.has("other-store"), false, "another store's product is left to its own page");
});

test("a refused request or a missing connection is named, never a price", async () => {
  const pool = [{ id: "a", affiliateUrl: "https://www.aliexpress.com/item/1005004921269497.html" }];
  const refused = await officialStorePrices(pool, { env, fetchImpl: fakeStore({ refuse: true }).fetchImpl });
  assert.deepEqual(refused.get("a"), { reason: "store_refused" });
  const unconnected = await officialStorePrices(pool, { env: {}, fetchImpl: fakeStore().fetchImpl });
  assert.deepEqual(unconnected.get("a"), { reason: "store_not_connected" });
});

test("the handler asks the official API first and reports a reason for every unread product", () => {
  const src = readFileSync(new URL("../api/price-watch.mjs", import.meta.url), "utf8");
  assert.match(src, /const official = await officialStorePrices\(pool, \{ reserve \}\);/);
  assert.match(src, /checked\.push\(\{ productId: p\.id, ok: false, reason: fromStore\.reason \}\)/);
  assert.match(src, /reason: "page_unreadable"/);
  assert.doesNotMatch(src, /checked\.push\(\{ productId: p\.id, ok: false \}\)/, "never a bare ok:false");
});

test("the site's own forwarder (/r?u=…) is unwrapped to its store link, never fetched (6.12: 10 of 35 products)", async () => {
  const wrapped = { id: "w", affiliateUrl: "https://likelink2.vercel.app/r?u=https%3A%2F%2Fs.click.aliexpress.com%2Fe%2F_c3NZgFY5&ref=trk-noa" };
  assert.equal(storeLinkOf(wrapped), "https://s.click.aliexpress.com/e/_c3NZgFY5");
  assert.equal(storeLinkOf({ affiliateUrl: "https://likelink2.vercel.app/r?pid=x", sourceUrl: "https://s.click.aliexpress.com/e/_abc" }), "https://s.click.aliexpress.com/e/_abc", "the source link counts too");
  assert.equal(storeLinkOf({ affiliateUrl: "https://evil.example/r?u=https%3A%2F%2Fs.click.aliexpress.com%2Fe%2F_x" }), "", "another host's forwarder is never unwrapped");
  assert.equal(storeLinkOf({ affiliateUrl: "https://likelink2.vercel.app/r?u=https%3A%2F%2Fexample.com%2Fp" }), "", "only an AliExpress link inside");
  const out = await officialStorePrices([wrapped], { env, fetchImpl: fakeStore().fetchImpl });
  assert.deepEqual(out.get("w"), { price: 19.9, currency: "ILS" });
});
