// The site's dupe lane on the trend shelf (the owner, 9.12: "כן למסלול דיופים גם באתר באיכות הכי גבוהה בעולם").
// A candidate the market's read alone refused joins the shop only above the channel lane's own bar (dupeLane.js),
// at most two a day, one per look, after the main lane. Unread is never a dupe.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chooseDupes, dupeEligible, SHELF, SHELF_DUPES } from "../scripts/catalog/shelf-pick.mjs";
import { DUPE_LANE } from "../src/lib/growth/dupeLane.js";

test("the site's dupe lane uses the channel lane's own numbers, never looser", () => {
  assert.equal(SHELF_DUPES.minWeekPct, DUPE_LANE.minWeekPct);
  assert.equal(SHELF_DUPES.minOrders, DUPE_LANE.minOrders);
  assert.equal(SHELF_DUPES.perDay, 2, "the site adds two a day; the channel posts up to DUPE_LANE.perDay");
  assert.deepEqual([...SHELF_DUPES.marketReasons].sort(), ["already_buzzing", "kind_saturated", "saturated_sellers"]);
});

test("only the market's refusal makes a dupe, and only hot enough", () => {
  const hot = { rise: 25, orders: 800 };
  assert.equal(dupeEligible(hot, { ok: false, reason: "kind_saturated" }), true);
  assert.equal(dupeEligible(hot, { ok: false, reason: "saturated_sellers" }), true);
  assert.equal(dupeEligible(hot, { ok: false, reason: "already_buzzing" }), true);
  // unread, tomorrow's read, a brand, mass, cooling, noise: never
  for (const reason of ["kind_unread", "market_unread", "market_read_tomorrow", "brand", "saturated_mass", "cooling", "growth_within_noise", "not_rising"]) {
    assert.equal(dupeEligible(hot, { ok: false, reason }), false, reason);
  }
  assert.equal(dupeEligible(hot, { ok: true }), false, "the main lane's pass is not a dupe");
  assert.equal(dupeEligible({ rise: 19, orders: 800 }, { ok: false, reason: "kind_saturated" }), false, "under +20% a week");
  assert.equal(dupeEligible({ rise: 40, orders: 499 }, { ok: false, reason: "kind_saturated" }), false, "under 500 orders");
  assert.equal(dupeEligible(hot, null), false);
});

test("at most two dupes a day, one per look, never a look the main lane took, within the shelf's 8", () => {
  const c = (id, look, rise) => ({ id, look, rise, orders: 900 });
  const main = [c("m1", "gold-hoops", 30)];
  const dupes = [c("d1", "gold-hoops", 90), c("d2", "hair-claw", 60), c("d3", "hair-claw", 70), c("d4", "heart-necklace", 50), c("d5", "seamless-set", 40)];
  const out = chooseDupes(dupes, { picks: main });
  assert.deepEqual(out.map((x) => x.id), ["d3", "d4"]);
  assert.ok(out.every((x) => x.lane === "dupe"));
  const full = Array.from({ length: SHELF.perDay }, (_, i) => c(`m${i}`, `look-${i}`, 10));
  assert.equal(chooseDupes(dupes, { picks: full }).length, 0, "a full shelf leaves no room");
  // shoes and bags: only with every photo screened by the image model
  assert.equal(chooseDupes([c("s1", "mary-janes", 80)]).length, 0);
  assert.equal(chooseDupes([{ ...c("s1", "mary-janes", 80), screen: { marks: "checked" } }]).length, 1);
});

test("the shelf runs the dupe lane through the same price and photo checks", () => {
  const src = readFileSync(new URL("../scripts/catalog/shelf-pick.mjs", import.meta.url), "utf8");
  assert.match(src, /dupe_price_above_look_median/);
  assert.match(src, /screenListing\(c, \{ marks: SHELF\.needsHerEye/);
  assert.match(src, /chooseDupes\(dupeScreened, \{ picks: mainPicks/);
});

test("the channel's dupes of the morning: hot, at the lane's bar, at or under the look's median, two a look", async () => {
  const { channelDupes } = await import("../scripts/catalog/shelf-pick.mjs");
  const med = new Map([["hoops", 20], ["claw", 10]]);
  const c = (id, look, rise, orders, price) => ({ id, look, rise, orders, price, currency: "ILS", title: `t${id}` }); // 17.12: the currency read at intake
  const out = channelDupes([c("1", "hoops", 90, 900, 18), c("2", "hoops", 80, 900, 19), c("3", "hoops", 70, 900, 15), c("4", "claw", 60, 900, 12), c("5", "claw", 50, 400, 9), c("6", "claw", 15, 900, 9)], med);
  assert.deepEqual(out.map((x) => x.itemId), ["1", "2"], "two a look; over the median, under 500 orders or under +20% never");
});

test("the pick step carries the server secret, so the channel's dupes are sent, never only counted (9.12)", async () => {
  const { readFileSync } = await import("node:fs");
  const wf = readFileSync(new URL("../.github/workflows/trend-shelf.yml", import.meta.url), "utf8");
  const step = wf.slice(wf.indexOf("id: pick"), wf.indexOf("node scripts/catalog/shelf-pick.mjs", wf.indexOf("id: pick")));
  assert.match(step, /AUTOPILOT_SECRET: \$\{\{ secrets\.AUTOPILOT_SECRET \}\}/);
});

test("the channel reads the shop's own dupes too, so a dupe added to the site stays on the channel's list (9.12)", () => {
  const src = readFileSync(new URL("../scripts/catalog/shelf-pick.mjs", import.meta.url), "utf8");
  assert.match(src, /cands\.filter\(\(x\) => onSite\.has\(String\(x\.id\)\)\)/);
  assert.match(src, /channelDupes\(okForChannel, medians\)/);
});

test("17.12 re-awakening: a product already on the site is read only inside today's leftover reads, a look once", async () => {
  const { reawakeOrder, SHELF, SHELF_REAWAKE } = await import("../scripts/catalog/shelf-pick.mjs");
  const c = (id, look, rise, listings = 500) => ({ id, look, rise, listings });
  const list = [c("1", "hoops", 30), c("2", "hoops", 90), c("3", "claw", 50), c("4", "claw", 10), c("5", "lamp", 40, 3000), c("6", "bag", 20)];
  assert.deepEqual(reawakeOrder(list, 0).map((x) => x.id), ["2", "3", "6"], "fastest first, one per look, a saturated look skipped");
  assert.equal(reawakeOrder(list, 0).length <= SHELF_REAWAKE.maxReads, true);
  assert.deepEqual(reawakeOrder(list, SHELF.marketReads - 1).map((x) => x.id), ["2"], "only the reads left of the daily budget");
  assert.deepEqual(reawakeOrder(list, SHELF.marketReads), [], "a spent budget reads nothing more");
  assert.deepEqual(reawakeOrder([], 0), [], "a quiet morning re-awakens nothing");
});

test("re-awakening: a confirmed unchanged ILS price gets a new reading time and receipt; everything else is preserved", async () => {
  const { readFileSync, writeFileSync, mkdtempSync, mkdirSync } = await import("node:fs");
  const { join } = await import("node:path");
  const { tmpdir } = await import("node:os");
  const { addItems } = await import("../scripts/catalog/trend-finder.mjs");
  const { evidenceDay, checkedDailyTrend } = await import("../src/lib/growth/dailyTrendEvidence.js");
  const now = Date.parse("2026-12-17T08:00:00Z");
  const dir = mkdtempSync(join(tmpdir(), "reawake-"));
  const product = { id: "ae-1005001234567", aliexpressId: "1005001234567", marketerId: "owner", status: "approved", title: "תיק", price: 20, currency: "ILS", priceSource: "aliexpress_api", priceCheckedAt: new Date(now - 86400000).toISOString(), affiliateUrl: "https://s.click.aliexpress.com/e/_x", image: "https://ae-pic-a1.aliexpress-media.com/kf/x.jpg" };
  const snap = join(dir, "kv.json");
  writeFileSync(snap, JSON.stringify({ keys: { "marketplace:products": [product], "marketplace:marketers": [{ id: "owner", slug: "alyostyle" }] } }));
  mkdirSync(join(dir, "looks"));
  const cand = (id, price) => ({ id, look: "bag", price, currency: "ILS", positive: 97, orders: 600, image: product.image });
  writeFileSync(join(dir, "looks", "candidates.json"), JSON.stringify({ at: new Date(now).toISOString(), picks: [cand("1005001234567", 20), cand("1005009999991", 30), cand("1005009999992", 40)] }));
  writeFileSync(join(dir, "picks.json"), JSON.stringify([{ ...cand("1005001234567", 20), orders: 600, rise: 25, screen: { clean: true, marks: "checked" }, lane: "reawake" }]));
  const env = { ALIEXPRESS_APP_KEY: "k", ALIEXPRESS_APP_SECRET: "s", ALIEXPRESS_TRACKING_ID: "t", GITHUB_WORKFLOW: "Trend shelf", GITHUB_REF: "refs/heads/main", RUNNER_TEMP: dir, SHELF_OUT: join(dir, "picks.json") };
  const body = { aliexpress_affiliate_productdetail_get_response: { resp_result: { resp_code: 200, result: { products: { product: [{ product_id: "1005001234567", evaluate_rate: "97.0%", target_sale_price: "20", target_sale_price_currency: "ILS", product_main_image_url: product.image }] } } } } };
  const fetchImpl = async () => new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
  const r = await addItems(["1005001234567"], { env, now, fetchImpl, snapshot: snap });
  assert.deepEqual(r.report.map((x) => x.status), ["REAWAKENED"]);
  const after = JSON.parse(readFileSync(snap, "utf8")).keys["marketplace:products"];
  assert.equal(after.length, 1, "never added twice");
  assert.equal(after[0].dailyTrendEvidence.day, evidenceDay(now));
  assert.equal(after[0].priceCheckedAt, new Date(now).toISOString());
  assert.ok(checkedDailyTrend(after[0], now), "a newly confirmed price can actually display the new receipt");
  for (const k of ["price", "currency", "affiliateUrl", "image", "title", "status", "marketerId"]) assert.equal(after[0][k], product[k]);
  const { dailyTrendEvidence, priceCheckedAt, ...rest } = after[0];
  assert.deepEqual(rest, Object.fromEntries(Object.entries(product).filter(([k]) => k !== "priceCheckedAt")));
  // The old code would stamp a receipt even for these incompatible detail reads.
  for (const [price, currency, expected] of [["50", "ILS", "DETAIL_PRICE_MISMATCH"], ["19", "ILS", "DETAIL_PRICE_MISMATCH"], ["20", "JPY", "DETAIL_PRICE_UNAVAILABLE"], ["20", "", "DETAIL_PRICE_UNAVAILABLE"]]) {
    writeFileSync(snap, JSON.stringify({ keys: { "marketplace:products": [product], "marketplace:marketers": [{ id: "owner", slug: "alyostyle" }] } }));
    const detail = structuredClone(body);
    const x = detail.aliexpress_affiliate_productdetail_get_response.resp_result.result.products.product[0];
    x.target_sale_price = price; x.target_sale_price_currency = currency;
    const run = await addItems(["1005001234567"], { env, now, snapshot: snap, fetchImpl: async () => new Response(JSON.stringify(detail), { status: 200 }) });
    assert.equal(run.written, false);
    assert.equal(run.report[0].dailyEvidence, expected);
    assert.deepEqual(JSON.parse(readFileSync(snap, "utf8")).keys["marketplace:products"], [product]);
  }
  // A new creator's array position must not change the recipient of an owner shelf receipt.
  writeFileSync(snap, JSON.stringify({ keys: { "marketplace:products": [product], "marketplace:marketers": [{ id: "other", slug: "other" }, { id: "owner", slug: "alyostyle" }] } }));
  const correctOwner = await addItems(["1005001234567"], { env, now, fetchImpl, snapshot: snap });
  assert.equal(correctOwner.report[0].status, "REAWAKENED");
  writeFileSync(snap, JSON.stringify({ keys: { "marketplace:products": [product], "marketplace:marketers": [{ id: "other", slug: "alyostyle" }, { id: "owner", slug: "alyostyle" }] } }));
  const ambiguous = await addItems(["1005001234567"], { env, now, snapshot: snap, fetchImpl: async () => { throw Error("no provider call allowed when owner is ambiguous"); } });
  assert.equal(ambiguous.outcome, "FAILED");
  writeFileSync(snap, JSON.stringify({ keys: { "marketplace:products": [product], "marketplace:marketers": [{ id: "owner", slug: "alyostyle" }] } }));
  const changedPhoto = structuredClone(body);
  changedPhoto.aliexpress_affiliate_productdetail_get_response.resp_result.result.products.product[0].product_main_image_url = "https://ae-pic-a1.aliexpress-media.com/kf/different.jpg";
  const photoRun = await addItems(["1005001234567"], { env, now, snapshot: snap, fetchImpl: async () => new Response(JSON.stringify(changedPhoto), { status: 200 }) });
  assert.equal(photoRun.written, false);
  assert.equal(photoRun.report[0].dailyEvidence, "DETAIL_NOT_QUALIFIED");
  // Without today's receipt it stays as it was.
  writeFileSync(snap, JSON.stringify({ keys: { "marketplace:products": [product], "marketplace:marketers": [{ id: "owner", slug: "alyostyle" }] } }));
  const quiet = await addItems(["1005001234567"], { env: { ...env, GITHUB_REF: "refs/heads/x" }, now, fetchImpl, snapshot: snap });
  assert.deepEqual(quiet.report.map((x) => x.status), ["ALREADY_ON_SITE"]);
  assert.equal(JSON.parse(readFileSync(snap, "utf8")).keys["marketplace:products"][0].dailyTrendEvidence, undefined);
});
