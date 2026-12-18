// The site's daily price sync in batches of 20 (scripts/catalog/price-sync.mjs, 6.12). The frozen sync script asked the
// store for the whole catalog in one request and 100 of 145 products came back "NOT_RETURNED". Pure; no network.
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SYNC_BATCH, sync } from "../scripts/catalog/price-sync.mjs";
import { signParams } from "../api/_utils/aliexpressAffiliate.mjs";

const NOW = Date.parse("2026-12-06T05:10:00Z");
const env = { ALIEXPRESS_APP_KEY: "552322", ALIEXPRESS_APP_SECRET: "secret", ALIEXPRESS_TRACKING_ID: "likelink" };
const item = (id) => ({
  product_id: id, target_sale_price: "21.5", target_sale_price_currency: "ILS",
  product_main_image_url: "https://ae-pic-a1.aliexpress-media.com/kf/main.jpg",
  product_small_image_urls: { string: ["https://ae-pic-a1.aliexpress-media.com/kf/main.jpg"] },
});
// A store that answers at most 20 items a request, like the real one.
const store = (sent, { code = 200 } = {}) => async (url, init = {}) => {
  if (init.method !== "POST") return { headers: { get: () => null }, text: async () => "" };
  const params = Object.fromEntries(new URLSearchParams(String(init.body)));
  sent.push(params);
  const product = code === 200 ? params.product_ids.split(",").slice(0, 20).map(item) : [];
  return { ok: true, status: 200, json: async () => ({ aliexpress_affiliate_productdetail_get_response: { resp_result: { resp_code: code, resp_msg: code === 200 ? "" : "refused", result: { products: { product } } } } }) };
};

test("every product with an item number is read, in signed batches of at most 20", async () => {
  const sent = [];
  const r = await sync({ env, write: false, now: NOW, fetchImpl: store(sent), ocr: false });
  assert.equal(SYNC_BATCH, 20);
  assert.equal(r.outcome, "OK");
  const asked = sent.flatMap((x) => x.product_ids.split(","));
  assert.ok(sent.every((x) => x.product_ids.split(",").length <= 20));
  assert.equal(new Set(asked).size, asked.length, "no item asked twice");
  assert.equal(r.batches, sent.length);
  for (const one of sent) { const { sign, ...rest } = one; assert.equal(sign, signParams(rest, "secret")); }
  const withItem = r.report.filter((x) => x.item);
  assert.ok(withItem.length > 20, "the catalog is larger than one batch");
  assert.ok(withItem.every((x) => x.status === "UPDATED"), "every product the store returns is updated");
});

test("a refusal stops the sync before anything is written; the store's 405 is an empty batch", async () => {
  const dir = mkdtempSync(join(tmpdir(), "price-sync-"));
  const copy = join(dir, "kv.json");
  const original = readFileSync(new URL("../public/snapshot/kv.json", import.meta.url), "utf8");
  writeFileSync(copy, original);
  const refused = await sync({ env, write: true, now: NOW, fetchImpl: store([], { code: 402 }), ocr: false, snapshot: copy });
  assert.equal(refused.outcome, "PROVIDER_ERROR");
  assert.equal(readFileSync(copy, "utf8"), original, "nothing written");
  const empty = await sync({ env, write: true, now: NOW, fetchImpl: store([], { code: 405 }), ocr: false, snapshot: copy });
  assert.equal(empty.outcome, "OK");
  assert.ok(empty.report.every((x) => x.status === "NOT_RETURNED"));
  assert.equal(readFileSync(copy, "utf8"), original, "nothing returned → nothing changed");
});

test("the workflow runs the batched sync, and the frozen script is imported read only", () => {
  const wf = readFileSync(new URL("../.github/workflows/catalog-sync.yml", import.meta.url), "utf8");
  assert.match(wf, /node scripts\/catalog\/price-sync\.mjs \$WRITE/);
  const src = readFileSync(new URL("../scripts/catalog/price-sync.mjs", import.meta.url), "utf8");
  assert.match(src, /from "\.\/sync-aliexpress\.mjs"/);
});

// 18.12: one "ServiceTimeout" stopped the whole day's sync and the workflow still ended green.
test("a store timeout asks the same batch again, at most twice a run; anything else still stops the sync", async () => {
  const { SYNC_RETRIES } = await import("../scripts/catalog/price-sync.mjs");
  assert.equal(SYNC_RETRIES, 2);
  const timeoutOnce = (sent, failures) => {
    const ok = store(sent);
    let left = failures;
    return async (url, init = {}) => {
      if (init.method === "POST" && left > 0) { left -= 1; sent.push({ timeout: true }); return { ok: true, status: 200, json: async () => ({ error_response: { code: "ServiceTimeout", msg: "The request has failed due to RPC timeout" } }) }; }
      return ok(url, init);
    };
  };
  const sleeps = [];
  const sleep = async (ms) => { sleeps.push(ms); };
  const sent = [];
  const r = await sync({ env, write: false, now: NOW, fetchImpl: timeoutOnce(sent, 1), ocr: false, sleep });
  assert.equal(r.outcome, "OK");
  assert.equal(r.retried, 1);
  assert.equal(sleeps.length, 1);
  const asked = sent.filter((x) => x.product_ids).flatMap((x) => x.product_ids.split(","));
  assert.equal(new Set(asked).size, asked.length, "the retried batch is the only extra request; no item asked twice after success");

  const dir = mkdtempSync(join(tmpdir(), "price-sync-"));
  const copy = join(dir, "kv.json");
  const original = readFileSync(new URL("../public/snapshot/kv.json", import.meta.url), "utf8");
  writeFileSync(copy, original);
  await assert.rejects(sync({ env, write: true, now: NOW, fetchImpl: timeoutOnce([], 99), ocr: false, snapshot: copy, sleep }), /ServiceTimeout/);
  assert.equal(readFileSync(copy, "utf8"), original, "nothing written after the last retry fails");

  const refusals = [];
  const refusedSleeps = [];
  const refused = async (url, init = {}) => { if (init.method === "POST") { refusals.push(1); return { ok: true, status: 200, json: async () => ({ error_response: { code: "InvalidAppKey", msg: "x" } }) }; } return store([])(url, init); };
  await assert.rejects(sync({ env, write: false, now: NOW, fetchImpl: refused, ocr: false, sleep: async (ms) => refusedSleeps.push(ms) }), /InvalidAppKey/);
  assert.equal(refusals.length, 1, "a refusal that is not a timeout is never asked again");
  assert.equal(refusedSleeps.length, 0);
});

test("the sync step fails visibly when the sync fails (pipefail)", () => {
  const wf = readFileSync(new URL("../.github/workflows/catalog-sync.yml", import.meta.url), "utf8");
  assert.match(wf, /set -o pipefail\n\s+node scripts\/catalog\/price-sync\.mjs \$WRITE \| tee/);
});

test("exactly two kinds of failure are retried, and a run makes at most batches + 2 calls", async () => {
  const { transientStoreError, SYNC_RETRIES } = await import("../scripts/catalog/price-sync.mjs");
  assert.equal(transientStoreError(new Error("aliexpress_provider_ServiceTimeout:The request has failed due to RPC timeout")), true, "seen 16.12 and 18.12");
  assert.equal(transientStoreError(Object.assign(new Error("The operation was aborted due to timeout"), { name: "TimeoutError" })), true, "this request's own 15 s timeout");
  for (const e of [new Error("aliexpress_provider_ServiceUnavailable:x"), Object.assign(new Error("aborted"), { name: "AbortError" }), new Error("aliexpress_provider_http_503"), new Error("aliexpress_provider_ApiCallLimit:ban 30 s"), new Error("aliexpress_provider_InvalidAppKey:x")]) {
    assert.equal(transientStoreError(e), false, e.message);
  }
  // A store that always times out: the run stops after batches tried + SYNC_RETRIES calls, never more.
  let posts = 0;
  const always = async (url, init = {}) => { if (init.method === "POST") { posts += 1; return { ok: true, status: 200, json: async () => ({ error_response: { code: "ServiceTimeout", msg: "t" } }) }; } return { headers: { get: () => null }, text: async () => "" }; };
  await assert.rejects(sync({ env, write: false, now: NOW, fetchImpl: always, ocr: false, sleep: async () => {} }), /ServiceTimeout/);
  assert.equal(posts, 1 + SYNC_RETRIES, "the first batch and two retries, then the sync stops");
  // A clean run counts one call a batch.
  const sent = [];
  const ok = await sync({ env, write: false, now: NOW, fetchImpl: store(sent), ocr: false, sleep: async () => {} });
  assert.equal(ok.calls, ok.batches);
  assert.ok(ok.calls <= ok.batches + SYNC_RETRIES);
});
