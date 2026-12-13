// 🚦 Product DNA's release gate (scripts/dna/score.mjs; the owner, 13.12): a numeric pass never stands in for
// a finished validation, and neither stands in for her approval. The gate's bars are the engine's own (unchanged).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { VALIDATION_CONDITIONS, releaseGate, upperBound } from "../scripts/dna/score.mjs";
import { GATE } from "../dna/lib/eval.js";

const all = (done) => ({ conditions: Object.fromEntries(VALIDATION_CONDITIONS.map((c) => [c, { done }])) });

test("the bars are the frozen engine's: 99% and 50%", () => {
  assert.equal(GATE.precisionLower, 0.99);
  assert.equal(GATE.recall, 0.5);
});

test("a numeric pass without the human reviewer is not release eligible", () => {
  const s = all(true);
  s.conditions.humanReviewDone = { done: false };
  const g = releaseGate({ pass: true }, s);
  assert.equal(g.NUMERIC_PASS, true);
  assert.equal(g.VALIDATION_COMPLETE, false);
  assert.equal(g.RELEASE_ELIGIBLE, false);
  assert.deepEqual(g.missing, ["humanReviewDone"]);
});

test("a finished validation without the numbers is not release eligible, and nothing is approved by a script", () => {
  assert.equal(releaseGate({ pass: false }, all(true)).RELEASE_ELIGIBLE, false);
  assert.equal(releaseGate({ pass: true }, {}).VALIDATION_COMPLETE, false, "no status file: nothing is done");
  const ok = releaseGate({ pass: true }, all(true));
  assert.equal(ok.RELEASE_ELIGIBLE, true);
  assert.equal(ok.PRODUCTION_APPROVED, false);
  assert.equal(releaseGate({ pass: true }, { ...all(true), productionApproved: { by: "script", day: "2026-12-13", words: "ok" } }).PRODUCTION_APPROVED, false);
  assert.equal(releaseGate({ pass: true }, { ...all(true), productionApproved: { by: "owner", day: "2026-12-30", words: "מאשרת" } }).PRODUCTION_APPROVED, true);
  assert.equal(releaseGate({ pass: false }, { ...all(true), productionApproved: { by: "owner", day: "2026-12-30", words: "מאשרת" } }).PRODUCTION_APPROVED, false, "approval never overrides the numbers");
});

test("today's recorded status keeps batch 2 not eligible, with the human review missing", () => {
  const status = JSON.parse(readFileSync(new URL("../dna/labels/status-2.json", import.meta.url), "utf8"));
  const g = releaseGate({ pass: false }, status);
  assert.equal(g.RELEASE_ELIGIBLE, false);
  assert.ok(g.missing.includes("humanReviewDone") && g.missing.includes("disagreementsResolved"));
  assert.equal(status.productionApproved, null);
});

test("zero found in a sample is a bound, never a hundred percent", () => {
  const u = upperBound(0, 100);
  assert.ok(u > 0.029 && u < 0.03);
  assert.ok(upperBound(2, 100) > 0.02 + 0.03);
  assert.equal(upperBound(0, 0), null);
});
