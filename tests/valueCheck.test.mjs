import { test } from "node:test";
import assert from "node:assert/strict";
import { valueOf, VALUE } from "../src/lib/growth/valueCheck.js";
import { cleanOpenList } from "../src/lib/growth/openListView.js";

const good = { state: "LOWER", now: 20, usual: 24, vsUsual: -17, readings: 9 };

test("value: good only when the price record, the store's feedback and its orders all clear the bars", () => {
  const v = valueOf({ verdict: good, entry: { rate: 97.4, orders: 820, weekPct: 31, listings: 300, shop: "1103456789" } });
  assert.equal(v.value_verdict, "GOOD_VALUE_BY_EVIDENCE");
  assert.equal(v.evidence.positive_feedback_pct.value, 97.4);
  assert.equal(v.brand.store_id, "1103456789");
  assert.equal(v.brand.official_store, "UNVERIFIED");
  assert.equal(valueOf({ verdict: good, entry: { rate: 91, orders: 820 } }).value_verdict, "PRICE_GOOD_QUALITY_SIGNALS_WEAK");
  assert.equal(valueOf({ verdict: good, entry: null }).value_verdict, "PRICE_GOOD_QUALITY_UNMEASURED");
  assert.equal(valueOf({ verdict: { state: "RAISED" }, entry: { rate: 99, orders: 9000 } }).value_verdict, "NOT_A_DEAL_NOW");
  assert.equal(valueOf({ verdict: null, entry: null }).value_verdict, "INSUFFICIENT_EVIDENCE");
});

test("value: stars and review counts are always named unavailable, a percentage is never turned into stars", () => {
  const v = valueOf({ verdict: good, entry: { rate: 98, orders: 400 } });
  assert.ok(v.unavailable.star_rating && v.unavailable.review_count && v.unavailable.comparable_products);
  assert.doesNotMatch(JSON.stringify(v), /"stars?"\s*:\s*\d|4\.\d ?★|\b[0-5]\.\d stars\b/i);
  assert.doesNotMatch(JSON.stringify(v.brand), /\b(original|authentic|genuine|fake|counterfeit)"/i);
  assert.deepEqual([VALUE.minPositivePct, VALUE.minOrders], [95, 300], "the store's deal-gate bars");
});

test("the open list passes the store's feedback share and store id, and drops bad values", () => {
  const raw = { d: "2026-12-16", open: [
    { id: "1005009000000001", link: "https://s.click.aliexpress.com/e/_abc", image: "https://ae-pic-a1.aliexpress-media.com/kf/S1.jpg", rate: 96.5, shop: "1103456789" },
    { id: "1005009000000002", link: "https://s.click.aliexpress.com/e/_abd", image: "https://ae-pic-a1.aliexpress-media.com/kf/S2.jpg", rate: 140, shop: "x9" },
  ] };
  const l = cleanOpenList(raw);
  assert.equal(l.open[0].rate, 96.5);
  assert.equal(l.open[0].shop, "1103456789");
  assert.equal(l.open[1].rate, null);
  assert.equal(l.open[1].shop, null);
});
