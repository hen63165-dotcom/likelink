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

// 🤝 Two reviewers (scripts/dna/agree.mjs): agreement, kappa, the disagreements, and a file accepted only whole.
import { agreement, checkReviewerFile, kappa, labelsSha } from "../scripts/dna/agree.mjs";

test("agreement and Cohen's kappa are computed by their definitions, skips left out", () => {
  const a = { k1: "SAME", k2: "SAME", k3: "SIMILAR", k4: "DIFFERENT", k5: "SKIP", k6: "VARIANT" };
  const b = { k1: "SAME", k2: "VARIANT", k3: "SIMILAR", k4: "DIFFERENT", k5: "SAME", k6: "VARIANT" };
  const r = agreement(a, b);
  assert.equal(r.compared, 5);
  assert.equal(r.skippedByEither, 1);
  assert.equal(r.agreeFour, 0.8);
  assert.deepEqual(r.disagreements, [{ key: "k2", a: "SAME", b: "VARIANT", onSame: true }]);
  assert.equal(kappa([["x", "x"], ["y", "y"]]), 1);
  assert.equal(kappa([["x", "y"], ["y", "x"]]), -1);
  assert.ok(Math.abs(kappa([["x", "x"], ["x", "y"], ["y", "x"], ["y", "y"]])) < 1e-12, "chance agreement is zero");
});

test("the second reviewer's file is accepted only complete and with its own fingerprint", () => {
  const keys = ["k1", "k2"];
  assert.match(checkReviewerFile({ labels: { k1: "SAME" } }, keys), /INCOMPLETE: 1/);
  assert.equal(checkReviewerFile({ labels: { k1: "SAME", k2: "MAYBE" } }, keys), "UNKNOWN_LABEL");
  const labels = { k1: "SAME", k2: "SKIP" };
  assert.equal(checkReviewerFile({ labels, sha256: "0".repeat(64) }, keys), "SHA256_MISMATCH");
  assert.equal(checkReviewerFile({ labels, sha256: labelsSha(labels) }, keys), null);
});
