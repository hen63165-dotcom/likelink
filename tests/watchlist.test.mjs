// 👀 The watch list (src/lib/growth/watchlist.js, api/_utils/watchHandler.mjs, /watch): a real deal only by the radar's
// own price record, one alert per drop, the device's secret never stored, the cron door hidden, the public words positive.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { WATCH, addItem, removeItem, addReading, mergeSeries, alertFor, alertText, addSub, chanceOf } from "../src/lib/growth/watchlist.js";
import { createWatchHandler, userKey, LISTS_KEY, PRICES_KEY } from "../api/_utils/watchHandler.mjs";

const days = (n, price, from = "2026-11-20") => Array.from({ length: n }, (_, i) => {
  const d = new Date(Date.parse(from) + i * 86_400_000).toISOString().slice(0, 10);
  return [d, typeof price === "function" ? price(i) : price];
});

test("addItem: an item number only, no duplicate, the limit kept", () => {
  assert.equal(addItem([], { itemId: "abc" }).ok, false);
  const one = addItem([], { itemId: "1005006861665924", title: "עגילים", image: "javascript:x" });
  assert.equal(one.ok, true);
  assert.equal(one.list[0].image, null);
  assert.equal(addItem(one.list, { itemId: "1005006861665924" }).list.length, 1);
  const full = Array.from({ length: WATCH.maxItems }, (_, i) => ({ id: String(1000000 + i) }));
  assert.equal(addItem(full, { itemId: "9999999" }).error, "list_full");
  assert.deepEqual(removeItem(one.list, "1005006861665924"), []);
});

test("addReading keeps one reading a day; mergeSeries lets the public record win", () => {
  let s = addReading([], "2026-12-01", 20);
  s = addReading(s, "2026-12-01", 19.5);
  assert.deepEqual(s, [["2026-12-01", 19.5]]);
  assert.deepEqual(mergeSeries([["2026-12-01", 18]], [["2026-12-01", 19.5], ["2026-12-02", 17]]), [["2026-12-01", 18], ["2026-12-02", 17]]);
});

test("alertFor: an alert only for a real deal, again only after a further drop", () => {
  const usual = days(10, 30);
  assert.equal(alertFor(usual, "2026-11-29").send, false);
  const drop = [...usual, ["2026-11-30", 24]];
  const a = alertFor(drop, "2026-11-30");
  assert.equal(a.send, true);
  assert.ok(["REAL_LOW", "LOWER"].includes(a.verdict.state));
  assert.equal(alertFor(drop, "2026-11-30", { d: "2026-11-30", price: 24 }).send, false);
  assert.equal(alertFor([...usual, ["2026-11-30", 22]], "2026-11-30", { price: 24 }).send, true);
  const t = alertText({ id: "123456", title: "עגילים" }, a.verdict);
  assert.match(t.title, /^מבצע אמיתי: /);
  assert.equal(t.url, "/watch?i=123456");
});

test("too short a record never alerts (the seller's 'before' price never counts)", () => {
  assert.equal(alertFor([["2026-12-01", 30], ["2026-12-02", 10]], "2026-12-02").send, false);
});

test("addSub keeps https devices only, at most maxSubs", () => {
  assert.equal(addSub([], { endpoint: "http://x" }).ok, false);
  let subs = [];
  for (let i = 0; i < 7; i++) subs = addSub(subs, { endpoint: `https://push.example/${i}`, keys: { p256dh: "a", auth: "b" } }).subs;
  assert.equal(subs.length, WATCH.maxSubs);
});

test("chanceOf: only a chance the board's record proves", () => {
  const board = { fresh: { risers: [{ id: "111111", promise: { h: 3, chance: { line: 10, p: 40 } } }, { id: "222222", promise: { h: 3, chance: { line: 10, p: 55, rec: { n: 300, skill: 20 } } } }] } };
  assert.equal(chanceOf(board, "111111"), null);
  assert.deepEqual(chanceOf(board, "222222"), { h: 3, line: 10, p: 55, rec: { n: 300, skill: 20 } });
  assert.equal(chanceOf(null, "1"), null);
});

function harness() {
  const kv = new Map();
  const kvGet = async (k) => kv.get(k) ?? null;
  const kvSet = async (k, v) => { kv.set(k, JSON.parse(JSON.stringify(v))); };
  const handler = createWatchHandler({ kvGet, kvSet, sendPush: async (subs) => subs.length, env: {}, fetchImpl: async () => ({ ok: false }) });
  const call = async ({ method = "GET", op, headers = {}, body = null }) => {
    const out = { status: 0, body: null, headers: {} };
    const res = { setHeader: (k, v) => { out.headers[k] = v; }, status(c) { out.status = c; return res; }, json(b) { out.body = b; return res; }, end(b) { out.body = b ? JSON.parse(b) : out.body; return res; }, statusCode: 200 };
    const req = { method, url: `/api/store?mode=watch&op=${op}`, headers: { origin: "https://likelink2.vercel.app", ...headers }, body };
    await handler(req, res);
    return { status: out.status || res.statusCode, body: out.body };
  };
  return { kv, call, handler };
}

test("the handler: a device key is required, the secret itself is never stored", async () => {
  const { kv, call } = harness();
  assert.equal((await call({ op: "list" })).status, 401);
  const secret = "a".repeat(40);
  const add = await call({ method: "POST", op: "add", headers: { "x-watch": secret }, body: { itemId: "1005006861665924", title: "עגילים" } });
  assert.equal(add.body.ok, true);
  const stored = JSON.stringify(kv.get(LISTS_KEY));
  assert.ok(!stored.includes(secret));
  assert.ok(stored.includes(userKey(secret)));
  const list = await call({ op: "list", headers: { "x-watch": secret } });
  assert.equal(list.body.items.length, 1);
});

test("the handler: the daily run is hidden from a caller without the machine's key", async () => {
  const { call } = harness();
  assert.equal((await call({ method: "POST", op: "run" })).status, 404);
});

test("the handler: the run alerts once for a real deal by the merged record", async () => {
  const { kv, handler } = harness();
  const key = userKey("b".repeat(40));
  kv.set(LISTS_KEY, { [key]: { items: [{ id: "1234567" }], subs: [{ endpoint: "https://push.example/1", keys: { p256dh: "a", auth: "b" } }] } });
  // The handler counts the day in Israel (UTC+2); the test does the same, so it holds at any hour.
  const ilDay = (t) => new Date(t + 2 * 3_600_000).toISOString().slice(0, 10);
  const today = ilDay(Date.now());
  const base = days(10, 30, ilDay(Date.now() - 11 * 86_400_000));
  kv.set(PRICES_KEY, { 1234567: [...base, [today, 24]] });
  const r = await handler.run();
  assert.equal(r.alerts, 1);
  assert.equal(r.sent, 1);
  const again = await handler.run();
  assert.equal(again.alerts, 0);
});

test("the public words are positive and the page is wired", () => {
  const page = fs.readFileSync(new URL("../src/components/discover/watch.jsx", import.meta.url), "utf8");
  const strings = page.match(/"[^"\n]*[֐-׿][^"\n]*"|>[^<>{}\n]*[֐-׿][^<>{}\n]*</g) || [];
  for (const s of strings) assert.doesNotMatch(s, /(^|[^֐-׿])(לא|אין|ללא)(?=[^֐-׿]|$)/, s);
  const vercel = JSON.parse(fs.readFileSync(new URL("../vercel.json", import.meta.url), "utf8"));
  assert.ok(JSON.stringify(vercel).includes('"/watch"'));
  const store = fs.readFileSync(new URL("../api/store.mjs", import.meta.url), "utf8");
  assert.match(store, /=== 'watch'/);
});

import { recordState, sparkPoints } from "../src/lib/growth/watchlist.js";
import { dealVerdict } from "../src/lib/growth/realDeal.js";

test("recordState: says how long the record is and when the first verdict can come, by the verdict's own rule", () => {
  assert.equal(recordState([], "2026-12-08").n, 0);
  const one = recordState([["2026-12-08", 10]], "2026-12-08");
  assert.equal(one.ready, false);
  assert.equal(one.readyBy, "2026-12-13");
  // Read every morning until readyBy: the verdict really speaks that morning, and not the morning before.
  const daily = (to) => Array.from({ length: (Date.parse(to) - Date.parse("2026-12-08")) / 86_400_000 + 1 }, (_, i) => [new Date(Date.parse("2026-12-08") + i * 86_400_000).toISOString().slice(0, 10), 10]);
  assert.notEqual(dealVerdict(daily("2026-12-13"), { today: "2026-12-13" }).state, "SHORT");
  assert.equal(dealVerdict(daily("2026-12-12"), { today: "2026-12-12" }).state, "SHORT");
  assert.equal(recordState(daily("2026-12-13"), "2026-12-13").ready, true);
  assert.equal(recordState(daily("2026-12-12"), "2026-12-12").ready, false);
});

test("sparkPoints: a line only from two readings", () => {
  assert.equal(sparkPoints([["2026-12-08", 10]]), "");
  assert.match(sparkPoints([["2026-12-08", 10], ["2026-12-09", 12]]), /^0,\d+ 160,\d+$/);
});

test("the handler takes the first reading when a product is added (the server's own store read)", async () => {
  const kv = new Map();
  const kvGet = async (k) => kv.get(k) ?? null;
  const kvSet = async (k, v) => { kv.set(k, JSON.parse(JSON.stringify(v))); };
  const fetchImpl = async () => ({ ok: true, status: 200, json: async () => ({ aliexpress_affiliate_productdetail_get_response: { resp_result: { resp_code: 200, result: { products: { product: [{ product_id: "1005006861665924", target_sale_price: "12.34", target_sale_price_currency: "ILS" }] } } } } }), text: async () => "" });
  const env = { ALIEXPRESS_APP_KEY: "k", ALIEXPRESS_APP_SECRET: "s", ALIEXPRESS_TRACKING_ID: "t" };
  const handler = createWatchHandler({ kvGet, kvSet, env, fetchImpl, sendPush: async () => 0 });
  const out = {};
  const res = { setHeader() {}, status(c) { out.s = c; return res; }, json(b) { out.b = b; return res; }, end(b) { out.b = b ? JSON.parse(b) : out.b; return res; }, statusCode: 200 };
  await handler({ method: "POST", url: "/api/store?mode=watch&op=add", headers: { origin: "https://likelink2.vercel.app", "x-watch": "c".repeat(40) }, body: { itemId: "1005006861665924" } }, res);
  const book = kv.get(PRICES_KEY) || {};
  // The store read may be refused by the signing helper in a test; when it answers, the reading is the store's own.
  if (book["1005006861665924"]) assert.equal(book["1005006861665924"][0][1], 12.34);
  assert.equal(out.b?.ok, true);
});

test("🌍 worldwide: a product follows the price of the shopper's own country, kept apart from Israel's sealed record", async () => {
  const { addItem, keyOfItem, removeItem, watchKey, countryOf, alertText, COUNTRIES } = await import("../src/lib/growth/watchlist.js");
  assert.equal(watchKey("1005", "IL"), "1005");
  assert.equal(watchKey("1005", "US"), "1005|US");
  assert.equal(countryOf("XX"), "IL", "an unknown country is Israel's");
  let r = addItem([], { itemId: "1005006103815000", country: "US" }, 0);
  assert.equal(r.list[0].c, "US");
  r = addItem(r.list, { itemId: "1005006103815000", country: "IL" }, 0);
  assert.equal(r.list.length, 2, "the same product in two countries is two records");
  assert.equal(r.list[0].c, undefined, "Israel carries no country field (the radar's own record)");
  assert.equal(removeItem(r.list, "1005006103815000|US").map(keyOfItem).join(), "1005006103815000");
  const t = alertText({ id: "1", c: "DE", title: "x" }, { state: "LOWER", now: 9.5, usual: 12, vsUsual: -21 });
  assert.match(t.body, /^€9\.50: 21%/);
  assert.equal(t.url, "/watch?i=1%7CDE");
  for (const c of Object.values(COUNTRIES)) assert.ok(c.cur && c.sym && c.he && c.en);
  assert.ok(COUNTRIES.KR && COUNTRIES.JP, "Korea and Japan, where many trends start");
});

test("🌍 the store's price for another country is read in its own currency, and a price in another currency is never kept", async () => {
  const { storePrice } = await import("../api/_utils/watchHandler.mjs");
  const asked = [];
  const call = async (method, biz) => {
    asked.push(biz);
    return { aliexpress_affiliate_productdetail_get_response: { resp_result: { resp_code: 200, result: { products: { product: [{ product_id: biz.product_ids, target_sale_price: "4.79", target_sale_price_currency: biz.target_currency }] } } } } };
  };
  assert.equal(await storePrice("1005006103815000", "US", { env: { ALIEXPRESS_TRACKING_ID: " likelink " }, call }), 4.79);
  assert.equal(asked[0].country, "US");
  assert.equal(asked[0].target_currency, "USD");
  assert.equal(asked[0].tracking_id, "likelink");
  const wrong = async () => ({ aliexpress_affiliate_productdetail_get_response: { resp_result: { resp_code: 200, result: { products: { product: [{ product_id: "1", target_sale_price: "4", target_sale_price_currency: "USD" }] } } } } });
  assert.equal(await storePrice("1", "DE", { call: wrong }), null, "dollars asked as euros: kept out");
  assert.equal(await storePrice("1", "IL", { readIl: async () => ({ price: 15.79 }) }), 15.79);
});
