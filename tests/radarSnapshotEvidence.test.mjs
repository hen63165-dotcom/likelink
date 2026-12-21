import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanSupplyRecord, supplyBoard, supplyCallRecord } from "../src/lib/growth/supplyGap.js";
import { countryEvidence, filterSignals, listingHistory, marketSnapshot, signalsOf, whyOf } from "../src/lib/radar/signals.js";

const at = "2026-12-20T03:05:00Z";
const concept = (state) => ({ supply: { state } });

test("public snapshot uses only aggregate measured types and the board date, even with a private list", () => {
  const supply = supplyBoard([concept("UNDERSUPPLIED"), concept("BALANCED"), concept("OVERSUPPLIED"), { id: "unmeasured" }]);
  const board = { at, supply, get concepts() { throw new Error("private"); } };
  assert.deepEqual(marketSnapshot(board), { day: "2026-12-20", measured: 3, under: 1, over: 1, rest: 1 });
  assert.equal(marketSnapshot({ at, supply: { measured: 3, under: 0, over: 0 } }).rest, 3);
});

test("a missing, inconsistent or undated snapshot cannot turn into a percentage", () => {
  const supply = { measured: 4, under: 1, over: 1 };
  for (const bad of [null, {}, { at: "2026-02-30", supply }, { at: "unavailable", supply },
    ...[{ measured: 0 }, { under: NaN }, { under: 0.5 }, { under: -1 }, { over: 4 }, { over: null }, { measured: "4" }]
      .map((patch) => ({ at, supply: { ...supply, ...patch } }))]) {
    assert.equal(marketSnapshot(bad), null);
  }
});

const entries = (role, ...results) => results.map((result) => ({ role, result }));
const sample = cleanSupplyRecord(supplyCallRecord([
  ...entries("call", "FOLLOWED", "QUIET", "QUIET", "UNREAD", null),
  ...entries("control", "FOLLOWED", "FOLLOWED", "QUIET", null),
]));

test("listing outcomes use the sealed rule and denominators, even when the comparison did better", () => {
  const value = listingHistory(Object.freeze(sample));
  assert.deepEqual(value, {
    calls: { graded: 3, followed: 1, rate: 33.3 }, control: { graded: 3, followed: 2, rate: 66.7 },
    pending: 1, unread: 1, days: 14, threshold: 15,
  });
  const quiet = cleanSupplyRecord(supplyCallRecord(entries("call", "QUIET")));
  assert.equal(listingHistory(quiet).calls.rate, 0);
  assert.equal(listingHistory(quiet).control, null);
});

test("incomplete or contradictory history stays unavailable, never a made-up zero", () => {
  assert.equal(listingHistory(), null);
  assert.equal(listingHistory(cleanSupplyRecord(supplyCallRecord(entries("call", null, "UNREAD")))), null);
  for (const patch of [{ rate: 0 }, { rate: NaN }, { followed: 4 }, { calls: 3 }, { pending: -1 },
    { gradeDays: 0 }, { followPct: null }, { graded: 3.1 }, { followed: null }]) {
    assert.equal(listingHistory({ ...sample, ...patch }), null);
  }
  assert.equal(listingHistory({ ...sample, control: { ...sample.control, followed: null } }).control, null);
});

test("search suggestions distinguish zero from missing data, with optional dates in both languages", () => {
  const row = { worldMeasured: 5, worldSearched: 0 };
  assert.match(whyOf(row, "en")[0], /suggestions in 0 of 5 countries\.$/);
  assert.match(whyOf({ ...row, worldDay: at })[0], /הצעות חיפוש.*20\.12/);
  for (const worldSearched of [null, -1, 6, NaN, undefined]) {
    assert.equal(countryEvidence({ ...row, worldSearched }), false);
    assert.deepEqual(whyOf({ ...row, worldSearched }), []);
  }
});

test("search tolerates Hebrew punctuation, hyphens, vowel marks and merged aliases", () => {
  const { list } = signalsOf({ concepts: [
    { id: "auto-watch-band", en: "watch band", today: { orders: 40 } },
    { id: "auto-watch-strap", en: "watch strap", today: { orders: 1 } },
    { id: "auto-bluetooth-earphones", en: "bluetooth earphones" },
  ] });
  assert.equal(filterSignals(list, { q: "WATCH-STRAP" })[0].id, "auto-watch-band");
  assert.equal(filterSignals(list, { q: "אוֹזניות בלוטות'" })[0].id, "auto-bluetooth-earphones");
  assert.deepEqual(filterSignals(list, { q: "watch strap", market: "passed" }), []);
});
