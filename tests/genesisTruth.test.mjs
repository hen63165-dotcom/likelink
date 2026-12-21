// EXP-014: the truth ledger's rules, pinned. A look back never reads superior; too few decided mornings is UNVERIFIED;
// a loss is INFERIOR; the protocol block is pinned by research/experiments/EXP-014.json.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { duelState, raceState, lookBackState, signP, truthLedger, STATES } from "../research/lib/genesisTruth.mjs";

test("the protocol block is the one EXP-014 pins", () => {
  const src = readFileSync("research/lib/genesisTruth.mjs", "utf8");
  const exp = JSON.parse(readFileSync("research/experiments/EXP-014.json", "utf8"));
  assert.equal(createHash("sha256").update(src.slice(0, src.indexOf("export "))).digest("hex"), exp.protocol_sha256);
});

test("sign test", () => {
  assert.equal(signP(0, 0), null);
  assert.ok(Math.abs(signP(1, 3) - 0.625) < 1e-9);
  assert.ok(signP(14, 2) < 0.01);
});

test("too few decided mornings is UNVERIFIED, whatever the hit shares", () => {
  assert.equal(duelState({ a: { hits: 90, of: 100 }, b: { hits: 10, of: 100 }, duel: { wins: 5, losses: 0 } }).state, "UNVERIFIED");
});

test("superiority needs wins > losses, p <= 0.05 and a higher hit share", () => {
  const a = { hits: 60, of: 200 }, b = { hits: 40, of: 200 };
  assert.equal(duelState({ a, b, duel: { wins: 13, losses: 2 } }).state, "SUPERIORITY_VERIFIED");
  assert.equal(duelState({ a: b, b: a, duel: { wins: 13, losses: 2 } }).state, "INCONCLUSIVE");
  assert.equal(duelState({ a, b, duel: { wins: 2, losses: 13 } }).state, "INFERIOR");
});

test("parity only inside the margin with enough picks", () => {
  const a = { hits: 2000, of: 8000 }, b = { hits: 2010, of: 8000 };
  assert.equal(duelState({ a, b, duel: { wins: 6, losses: 6 } }).state, "PARITY_VERIFIED");
  assert.equal(duelState({ a: { hits: 20, of: 80 }, b: { hits: 21, of: 80 }, duel: { wins: 6, losses: 6 } }).state, "INCONCLUSIVE");
});

test("races and look backs", () => {
  assert.equal(raceState({ ahead: 0, behind: 5 }).state, "UNVERIFIED");
  assert.equal(raceState({ ahead: 0, behind: 12 }).state, "INFERIOR");
  assert.equal(raceState({ ahead: 12, behind: 0 }).state, "SUPERIORITY_VERIFIED");
  assert.equal(lookBackState({ verdict: "NOT_PROVEN", below: true }).state, "INFERIOR");
  assert.equal(lookBackState({ verdict: "LEADS", below: false }).state, "INCONCLUSIVE");
});

test("the ledger on an empty board claims nothing", () => {
  const L = truthLedger({}, {});
  assert.equal(L.superiority, false);
  assert.equal(L.count.SUPERIORITY_VERIFIED, 0);
  for (const r of L.rows) assert.ok(STATES.includes(r.state));
});
