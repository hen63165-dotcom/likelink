// EXP-015: the second protocol's rules, pinned.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { holm, interval, worstCase, evidenceLevel, duelState2, availability, researchQueue, truthLedger2 } from "../research/lib/genesisTruth2.mjs";

const signed = { rootOk: true, sig: "OK", inRoot: true };

test("the protocol block is the one EXP-015 pins, and EXP-014's is unchanged", () => {
  for (const [f, id, cut] of [["genesisTruth2.mjs", "EXP-015", "import {"], ["genesisTruth.mjs", "EXP-014", "export "]]) {
    const src = readFileSync(`research/lib/${f}`, "utf8");
    const exp = JSON.parse(readFileSync(`research/experiments/${id}.json`, "utf8"));
    assert.equal(createHash("sha256").update(src.slice(0, src.indexOf(cut))).digest("hex"), exp.protocol_sha256, id);
  }
});

test("Holm adjusts together and keeps order", () => {
  assert.deepEqual(holm([0.01, 0.04, null, 0.03]), [0.03, 0.06, null, 0.06]);
});

test("the design effect widens the interval", () => {
  const a = { hits: 60, of: 200 }, b = { hits: 40, of: 200 };
  assert.ok(interval(a, b, 3).lo < interval(a, b, 1).lo);
});

test("coverage: missing picks of the side under test count as misses", () => {
  const w = worstCase({ hits: 30, of: 80 }, { hits: 30, of: 100 });
  assert.equal(w.applied, true);
  assert.deepEqual(w.a, { hits: 30, of: 100 });
  assert.equal(worstCase({ hits: 30, of: 95 }, { hits: 30, of: 100 }).applied, false);
});

test("unsigned evidence can never be superior or inferior", () => {
  const big = { a: { hits: 300, of: 600 }, b: { hits: 100, of: 600 }, duel: { wins: 15, losses: 1 }, pAdj: 0.001 };
  assert.equal(duelState2({ ...big, evidence: { rootOk: true, sig: "BAD", inRoot: true } }).state, "UNVERIFIED");
  assert.equal(duelState2({ ...big, evidence: signed }).state, "SUPERIORITY_VERIFIED");
  assert.equal(evidenceLevel(signed).level, "SIGNED_ROOT_TOTALS_NOT_RECOMPUTED");
});

test("significant but below the business bar is not superiority", () => {
  const r = duelState2({ a: { hits: 620, of: 2000 }, b: { hits: 600, of: 2000 }, duel: { wins: 15, losses: 2 }, pAdj: 0.01, evidence: signed });
  assert.equal(r.state, "INCONCLUSIVE");
  assert.equal(r.why, "significant_below_the_business_bar");
});

test("a lead that the worst case reverses is not superiority", () => {
  const r = duelState2({ a: { hits: 30, of: 60 }, b: { hits: 80, of: 200 }, duel: { wins: 14, losses: 1 }, pAdj: 0.01, evidence: signed });
  assert.notEqual(r.state, "SUPERIORITY_VERIFIED");
});

test("availability: checked now, an alternative is named and never called equivalent", () => {
  assert.equal(availability({ requirements: [{ what: "a", ok: true }] }).state, "AVAILABLE");
  const alt = availability({ requirements: [{ what: "budget", ok: false }], alternatives: [{ id: "x", what: "free", requirements: [{ what: "code", ok: true }] }] });
  assert.equal(alt.state, "ALTERNATIVE_AVAILABLE");
  assert.equal(alt.alternative.equivalent, false);
  assert.equal(availability({ requirements: [{ what: "key", ok: false }] }).state, "BLOCKED");
  assert.equal(availability({ requirements: [{ what: "key", ok: null }] }).state, "UNCHECKED");
});

test("failures feed the existing failure memory; an unstudied INFERIOR row is owed", () => {
  const rows = [{ id: "a", state: "INFERIOR" }, { id: "b", state: "UNVERIFIED" }, { id: "c", state: "INFERIOR" }];
  const q = researchQueue(rows, "2026-12-21", { a: "EXP-016" });
  assert.equal(q.find((x) => x.id === "a").owed, false);
  assert.equal(q.find((x) => x.id === "c").owed, true);
  assert.equal(q.find((x) => x.id === "b").nextInvestigation, "MEASUREMENT_COVERAGE");
  assert.equal(q.find((x) => x.id === "a").nextInvestigation, "PREDICTION_ERROR_REVIEW");
});

test("an empty board claims nothing", () => {
  const L = truthLedger2({}, { day: "2026-12-21" });
  assert.equal(L.superiority, false);
});
