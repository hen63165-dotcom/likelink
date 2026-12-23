// 📈 The shelf with no list of styles, rising only (the owner, 23.12: "widen it from 37 to no limit, with no style
// defined… take the 'not saturated' rule off and keep only what rises strongly").
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { OPEN, fanMerch, risingPool, toCandidate } from "../scripts/catalog/open-candidates.mjs";
import { SHELF_RULE } from "../scripts/catalog/shelf-pick.mjs";
import { STORE_GATE, beforeMarket, risingGate, storeVerdict } from "../src/lib/growth/storeGate.js";
import { HOT } from "../src/lib/growth/radarOpportunity.js";

const day = (i) => new Date(Date.UTC(2026, 11, 1 + i)).toISOString().slice(0, 10);
const series = (from, to) => [[day(0), from], [day(7), to]];

test("rising only: the number of sellers refuses nothing, the name and a flat week still do", () => {
  const hot = { title: "Ripple glass cup set kitchen", series: series(1000, 1600) };
  assert.equal(risingGate(hot).ok, true);
  assert.equal(risingGate({ ...hot, series: series(1000, 1000) }).ok, false);
  assert.equal(risingGate({ ...hot, series: series(1000, 900) }).reason, "cooling");
  assert.equal(risingGate({ ...hot, series: [[day(7), 1600]] }).reason, "measured_once");
  assert.ok(risingGate({ ...hot, title: "Nike Air cup" }).reason, "a brand name is refused as before");
  // 9,000 orders a month: the gate of 1.12 refuses it as mass, rising only keeps it when it rises.
  const big = { title: "Ripple glass cup set kitchen", orders: 9000, series: series(6000, 9000) };
  assert.equal(beforeMarket(big).reason, "saturated_mass");
  assert.equal(risingGate(big).ok, true);
  // The gate of 1.12 itself is untouched (the channel and the guard's old switch still read it).
  assert.equal(storeVerdict({ ...hot, orders: 1600, kindListings: 2313 }, { phrase: "ripple glass", similar: 300, suggestions: [] }).reason, "kind_saturated");
  assert.equal(SHELF_RULE.saturationRefuses, false);
  assert.equal(STORE_GATE.risingWeek, HOT.risingWeek, "no bar of its own: the radar's own 'rising'");
});

test("no list of styles: every listing the radar read today that rises now, the fastest first", () => {
  const pool = {
    a: { id: "1005000000000001", title: "Cloud shaped night lamp", category: "home" },
    b: { id: "1005000000000002", title: "Beaded phone strap", category: "phones" },
    c: { id: "1005000000000003", title: "Garlic press steel", category: "kitchen" },
    d: { id: "1005000000000004", title: "Christmas tree balls", category: "home" },
    e: { id: "1005000000000005", title: "Adidas style socks", category: "fashion" },
    f: { id: "1005000000000006", title: "Wave mirror wall", category: "home" },
  };
  const items = {
    1005000000000001: series(400, 520), 1005000000000002: series(300, 900), 1005000000000003: series(800, 800),
    1005000000000004: series(300, 900), 1005000000000005: series(300, 900), 1005000000000006: [[day(0), 300], [day(6), 900]],
  };
  const r = risingPool(pool, items, day(7));
  assert.deepEqual(r.map((x) => x.id), ["1005000000000002", "1005000000000001"], "flat, seasonal, a brand and one not read today stay out");
  assert.ok(r[0].weekPct > r[1].weekPct);
  assert.ok(r.every((x) => Array.isArray(x.series)));
});

test("a candidate needs a verified shekel price, a photo and the 95% floor; nothing is guessed", () => {
  const r = { id: "1005000000000002", title: "Beaded phone strap", category: "phones", orders: 900 };
  const p = { product_title: "Beaded phone strap charm", target_sale_price: "12.5", target_sale_price_currency: "ILS", product_main_image_url: "https://ae01.alicdn.com/kf/x.jpg", evaluate_rate: "96.2%", product_small_image_urls: { string: ["https://ae01.alicdn.com/kf/y.jpg"] } };
  const c = toCandidate(r, p);
  assert.equal(c.look, "all-phones");
  assert.equal(c.currency, "ILS");
  assert.equal(c.source, "radar-pool");
  assert.equal(toCandidate(r, { ...p, target_sale_price_currency: "USD" }), null);
  assert.equal(toCandidate(r, { ...p, evaluate_rate: "93%" }), null);
  assert.equal(toCandidate(r, { ...p, evaluate_rate: undefined }), null);
  assert.equal(toCandidate(r, { ...p, product_main_image_url: "" }), null);
  assert.equal(OPEN.minPositive, 95);
});

test("the wiring: the radar's state is opened read only, and the shelf says which rule chose", () => {
  const wf = readFileSync(".github/workflows/trend-shelf.yml", "utf8");
  assert.match(wf, /radar-state\.mjs unpack/);
  assert.match(wf, /open-candidates\.mjs/);
  assert.ok(!/radar-state\.mjs pack/.test(wf), "never written back");
  const src = readFileSync("scripts/catalog/shelf-pick.mjs", "utf8");
  assert.match(src, /rising-only-23\.12/);
  assert.match(src, /screen_tomorrow/);
  const open = readFileSync("scripts/catalog/open-candidates.mjs", "utf8");
  assert.ok(!/writeFileSync\(join\(stateDir/.test(open));
});

test("23.12: a pop group's fan merchandise is never a new shelf candidate, in the store's English or Hebrew words", () => {
  assert.equal(fanMerch("New CORTIS Plush Idol Photocard Holder 3 Inch Card Case Keychain Fans Gifts"), true);
  assert.equal(fanMerch("מחזיק כרטיסי תמונה חדש של CORTIS Plush Idol, מחזיק מפתחות, מתנות לאוהדים"), true);
  assert.equal(fanMerch("Kpop lightstick keyring"), true);
  assert.equal(fanMerch("Meridian massage brush 5 claws resin gua sha"), false);
  assert.equal(fanMerch("מנורת שולחן פטריות חמודה"), false);
  assert.equal(fanMerch("Ceiling fan remote control"), false, "a fan that cools is not a fan club");
});
