// 🛡️🐤⏱️🔑 The case against (audit.js), the canary (calibrate.js), the lead–lag matrix (leadlag.js),
// the black-box weights commitment and V2's derived state key (scripts/radar-v2/state.mjs).
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { AUDIT, REGULATED, auditOf, shapeOf } from "../radar-v2/lib/audit.js";
import { CANARY, canaryDecision, weightsCommitLines } from "../radar-v2/lib/calibrate.js";
import { addLags, lagMatrix } from "../radar-v2/lib/leadlag.js";
import { PRIOR } from "../radar-v2/lib/score.js";
import { addDays, daysBetween } from "../radar-v2/lib/config.js";
import { keyLine, keyOfLedger, bookText } from "../radar-v2/lib/ledger.js";

const sha = (t) => createHash("sha256").update(t).digest("hex");
const day = (n) => addDays("2026-11-20", n);
const f0 = (extra = {}) => ({ id: "lk_aaaaaaaaaa", basket: ["1"], sellers: 3, vel: { span: 7, orders: 200 }, ...extra });

test("regulated kinds are never sealed; a word list on the title, said as such", () => {
  for (const t of ["Portable Power Bank 20000mAh", "18650 lithium battery", "Vitamin C Face Serum", "Mini FPV Drone", "Neodymium magnetic balls", "Kitchen knife set"]) assert.ok(REGULATED.test(t), t);
  for (const t of ["Cloud lamp humidifier", "Knitted ear muffs", "Phone stand"]) assert.ok(!REGULATED.test(t), t);
  const a = auditOf(f0(), { pool: { 1: { title: "Portable power bank slim" } }, items: {} }, day(7));
  assert.equal(a.pass, false);
  assert.deepEqual(a.hard, ["regulated"]);
});

test("one jump carrying the growth is a push, never sealed; rising every interval is compounding", () => {
  const shock = { 1: [[day(0), 100], [day(1), 101], [day(2), 102], [day(3), 300], [day(4), 302], [day(5), 303]] };
  assert.equal(shapeOf(["1"], shock, day(5)).shape, "shock");
  assert.equal(auditOf(f0(), { pool: { 1: { title: "x" } }, items: shock }, day(5)).hard[0], "spike");
  const comp = { 1: [[day(0), 100], [day(1), 110], [day(2), 121], [day(3), 133], [day(4), 146], [day(5), 161]] };
  assert.equal(shapeOf(["1"], comp, day(5)).shape, "compounding");
  assert.equal(auditOf(f0(), { pool: { 1: { title: "x" } }, items: comp }, day(5)).pass, true);
  assert.equal(shapeOf(["1"], { 1: [[day(0), 1]] }, day(5)), null, "too few readings: no shape is said");
});

test("a price cut inside the growth window, one listing carrying it, one seller: discounted, never hidden", () => {
  const items = { 1: [[day(0), 100], [day(7), 160]], 2: [[day(0), 100], [day(7), 101]] };
  const prices = { 1: [[day(0), 50], [day(7), 35]], 2: [[day(0), 20], [day(7), 20]] };
  const a = auditOf(f0({ basket: ["1", "2"], sellers: 1 }), { pool: { 1: { title: "x" }, 2: { title: "y" } }, items, prices }, day(7));
  assert.equal(a.pass, true);
  assert.deepEqual(a.soft.sort(), ["one_listing", "one_seller", "promo"]);
  assert.equal(a.factor, Math.round(AUDIT.factor.promo * AUDIT.factor.one_listing * AUDIT.factor.one_seller * 1000) / 1000);
});

test("the canary replaces the weights in use only when its sealed record beats V2 and the ranking; else it is rolled back", () => {
  const row = (w, l, t, p, canary = 30, rank = 20) => ({ canaryDuel: { days: w + l + t, wins: w, losses: l, ties: t, p }, canary: { rate: canary }, rank: { rate: rank } });
  assert.equal(canaryDecision(row(2, 0, 1, 0.5), day(0), day(3), { daysBetween }), "keep", "too few days");
  assert.equal(canaryDecision(row(9, 1, 2, 0.02), day(0), day(12), { daysBetween }), "promote");
  assert.equal(canaryDecision(row(9, 1, 2, 0.02, 15, 20), day(0), day(12), { daysBetween }), "keep", "never promoted below the simple ranking");
  assert.equal(canaryDecision(row(1, 9, 2, 0.02), day(0), day(12), { daysBetween }), "rollback");
  assert.equal(canaryDecision(row(5, 5, 2, 1), day(0), day(CANARY.maxDays + 1), { daysBetween }), "rollback", "a canary that proves nothing expires");
});

test("the weights book commits to the numbers without showing them", () => {
  const lines = weightsCommitLines({ 7: { current: PRIOR, canary: null }, 14: { current: PRIOR } }, sha);
  assert.equal(lines.length, 2);
  assert.match(lines[0], /^w\|7\|current\|prior-1\|[0-9a-f]{64}$/);
  assert.ok(!lines.join("\n").includes(String(PRIOR.w.low)), "no weight in the public text");
  assert.equal(lines[0].split("|")[4], sha(JSON.stringify({ bias: PRIOR.bias, w: PRIOR.w })), "anyone given the numbers later can check them");
});

test("the genesis key book: the public key the chain fixed, read back from the public ledger", () => {
  const k = { alg: "Ed25519", kid: "0123456789abcdef", pub: "A".repeat(43) + "=", since: "2026-11-30" };
  const pub = { days: [{ d: "2026-11-30", revealed: { k: bookText("2026-11-30", "k", [keyLine(k)]) } }] };
  assert.deepEqual(keyOfLedger(pub), { d: "2026-11-30", ...k });
  assert.equal(keyOfLedger({ days: [] }), null);
});

test("the lead–lag matrix is learned from observed arrivals only, per area and country, from 3 cases", () => {
  const g = (d, markets) => ({ kind: "a", d, e: "lk_x", markets });
  let lags = addLags({}, [g(day(0), { gb: day(4) }), g(day(1), { gb: day(7), de: day(9) })], () => "home");
  assert.deepEqual(lagMatrix(lags), {}, "under 3 cases: nothing is said");
  lags = addLags(lags, [g(day(2), { gb: day(7) })], () => "home");
  assert.deepEqual(lagMatrix(lags), { home: { gb: { days: 5, n: 3 } } });
});

test("V2's state key is derived (HKDF-SHA256, V2's own salt) from the machine secret: nothing to set by hand; older files still open", async () => {
  const { v2Keys, packV2, unpackV2 } = await import("../scripts/radar-v2/state.mjs");
  const { sealStrong } = await import("../scripts/catalog/radar-state.mjs");
  const env = { AUTOPILOT_SECRET: "machine-secret-123" };
  const keys = v2Keys(env);
  assert.equal(keys.find((k) => !k.legacy).id, "v2-hkdf", "no owner key needed");
  assert.equal(keys[0].key.length, 32);
  const { stateKeys } = await import("../scripts/catalog/radar-state.mjs");
  assert.ok(!stateKeys(env).some((k) => keys.some((x) => x.key.equals(k.key))), "never one of V1's keys");
  const dir = mkdtempSync(join(tmpdir(), "v2key-"));
  writeFileSync(join(dir, "v2-entities.json"), '{"a":1}');
  assert.equal(packV2(dir, { env }).key, "v2-hkdf");
  writeFileSync(join(dir, "v2-entities.json"), "{}");
  assert.equal(unpackV2(dir, { env }).key, "v2-hkdf");
  assert.equal(readFileSync(join(dir, "v2-entities.json"), "utf8"), '{"a":1}');
  // A file written before the HKDF key (the sha256 label) still opens.
  const legacy = keys.find((k) => k.id === "v2-machine-legacy");
  writeFileSync(join(dir, "state-v2.enc"), sealStrong({ "v2-world.json": '{"old":true}' }, legacy.key));
  assert.equal(unpackV2(dir, { env }).key, "v2-machine-legacy");
  assert.throws(() => v2Keys({}), /AUTOPILOT_SECRET/);
});
