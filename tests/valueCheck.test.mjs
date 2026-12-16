import { test } from "node:test";
import assert from "node:assert/strict";
import { valueOf, storeFacts, VALUE } from "../src/lib/growth/valueCheck.js";
import { cleanOpenList } from "../src/lib/growth/openListView.js";

const good = { state: "LOWER", now: 20, usual: 24, vsUsual: -17, readings: 9 };
const D = { listDay: "2026-12-16", today: "2026-12-16" };
const bv = (entry, verdict = good, d = D) => valueOf({ verdict, entry, ...d }).buyer_value.verdict;

test("buyer value: each boundary of the bars (95% feedback, 300 orders) and of the price states", () => {
  assert.equal(bv({ rate: 95, orders: 300 }), "GOOD_VALUE_BY_EVIDENCE", "exactly on both bars passes");
  assert.equal(bv({ rate: 94.9, orders: 300 }), "PRICE_GOOD_QUALITY_SIGNALS_WEAK");
  assert.equal(bv({ rate: 95, orders: 299 }), "PRICE_GOOD_QUALITY_SIGNALS_WEAK");
  assert.equal(bv({ rate: 99, orders: 900 }, { state: "REAL_LOW" }), "GOOD_VALUE_BY_EVIDENCE");
  assert.equal(bv({ rate: 99, orders: 900 }, { state: "SAME" }), "INSUFFICIENT_EVIDENCE");
  assert.equal(bv({ rate: 99, orders: 900 }, { state: "HIGHER" }), "NOT_A_DEAL_NOW");
  assert.equal(bv({ rate: 99, orders: 900 }, { state: "RAISED" }), "NOT_A_DEAL_NOW");
  assert.equal(bv({ rate: 99, orders: 900 }, null), "INSUFFICIENT_EVIDENCE");
  assert.equal(bv(null), "PRICE_GOOD_QUALITY_UNMEASURED");
  assert.equal(bv({ rate: 99 }), "PRICE_GOOD_QUALITY_UNMEASURED", "a missing figure is unmeasured, never 0");
});

test("demand and competition are described apart and never change buyer value", () => {
  const base = { rate: 97, orders: 800 };
  for (const extra of [{ weekPct: 400, listings: 50 }, { weekPct: -60, listings: 90000 }, {}]) {
    assert.equal(bv({ ...base, ...extra }), "GOOD_VALUE_BY_EVIDENCE");
  }
  const d = (w) => valueOf({ verdict: good, entry: { weekPct: w }, ...D }).demand.state;
  assert.equal(d(10), "RISING"); assert.equal(d(9.9), "STEADY"); assert.equal(d(-5), "COOLING"); assert.equal(d(-4.9), "STEADY");
  assert.equal(valueOf({ verdict: good, entry: {}, ...D }).demand.state, "UNMEASURED");
  const c = (n) => valueOf({ verdict: good, entry: { listings: n }, ...D }).competition.state;
  assert.equal(c(2000), "OPEN"); assert.equal(c(2001), "CROWDED"); assert.equal(c(null), "UNMEASURED");
  assert.deepEqual(valueOf({}).buyer_value.decided_by, ["price_vs_usual", "positive_feedback_pct", "orders_30d"]);
  assert.deepEqual([VALUE.minPositivePct, VALUE.minOrders, VALUE.risingWeekPct, VALUE.coolingWeekPct, VALUE.maxSimilar], [95, 300, 10, -5, 2000]);
});

test("provenance: figures carry their day; stale, out-of-range or missing figures are never used", () => {
  const v = valueOf({ verdict: good, entry: { rate: 97, orders: 800, weekPct: 20, listings: 300 }, ...D });
  assert.equal(v.buyer_value.positive_feedback_pct.measured_on, "2026-12-16");
  assert.equal(v.demand.measured_on, "2026-12-16");
  const old = valueOf({ verdict: good, entry: { rate: 97, orders: 800, weekPct: 20, listings: 300 }, listDay: "2026-12-13", today: "2026-12-16" });
  assert.equal(old.buyer_value.verdict, "PRICE_GOOD_QUALITY_UNMEASURED", "3 days old: stale");
  assert.equal(old.demand.state, "UNMEASURED");
  assert.match(old.unavailable.store_figures, /older than 2 days/);
  assert.equal(valueOf({ verdict: good, entry: { rate: 97, orders: 800 }, listDay: "2026-12-14", today: "2026-12-16" }).buyer_value.verdict, "GOOD_VALUE_BY_EVIDENCE", "2 days old is still fresh");
  assert.equal(storeFacts({ rate: 140 }, D).rate, null);
  assert.equal(storeFacts({ rate: 0 }, D).rate, null);
  assert.equal(storeFacts({ orders: -3 }, D).orders, null);
  assert.equal(storeFacts({ rate: 97 }, { listDay: null, today: "2026-12-16" }).stale, true, "an undated list is stale");
});

test("never stars, never authenticity: unavailable named, official store always unverified", () => {
  const v = valueOf({ verdict: good, entry: { rate: 98, orders: 400, shop: "1103456789" }, ...D });
  assert.ok(v.unavailable.star_rating && v.unavailable.review_count && v.unavailable.comparable_products);
  assert.doesNotMatch(JSON.stringify(v), /"stars?"\s*:\s*\d|★|\b[0-5]\.\d stars\b/i);
  assert.equal(v.brand.store_id, "1103456789");
  assert.equal(v.brand.official_store, "UNVERIFIED");
  assert.doesNotMatch(JSON.stringify(v.brand), /"(original|authentic|genuine|fake|counterfeit)"/i);
});

test("the open list passes the store's feedback share and store id, and drops bad values", () => {
  const raw = { d: "2026-12-16", open: [
    { id: "1005009000000001", link: "https://s.click.aliexpress.com/e/_abc", image: "https://ae-pic-a1.aliexpress-media.com/kf/S1.jpg", rate: 96.5, shop: "1103456789" },
    { id: "1005009000000002", link: "https://s.click.aliexpress.com/e/_abd", image: "https://ae-pic-a1.aliexpress-media.com/kf/S2.jpg", rate: 140, shop: "x9" },
  ] };
  const l = cleanOpenList(raw);
  assert.equal(l.open[0].rate, 96.5); assert.equal(l.open[0].shop, "1103456789");
  assert.equal(l.open[1].rate, null); assert.equal(l.open[1].shop, null);
});
