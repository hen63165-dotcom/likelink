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
  const c = (id, look, rise, orders, price) => ({ id, look, rise, orders, price, title: `t${id}` });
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
