// 🧭 The edge lab (radar-v3/lib/edgeLab.js; the owner, 5.12: "find the way, check it a million times, then
// connect"): does a listing's store or kind, starting to run, pick the products that take off better than
// the simple ranking? These tests pin that the lab finds a planted store effect the ranking misses, that no
// morning sees its future, that a listing first seen after a morning is not part of it, and that the runner
// prints totals only.
import test from "node:test";
import assert from "node:assert/strict";
import { RULES, edgeRun, edgeTotals, edgeVerdict, neighboursAt } from "../radar-v3/lib/edgeLab.js";
import { verdictLines } from "../scripts/radar-v3/edge-eval.mjs";

const D0 = Date.parse("2026-11-01T00:00:00Z");
const day = (i) => new Date(D0 + i * 86_400_000).toISOString().slice(0, 10);
const N = 24; // days of readings
const series = (f) => Array.from({ length: N }, (_, i) => [day(i), Math.round(f(i))]);

// A world where the store, not the listing's own pace, tells the takeoff:
//   10 hot stores × (2 scouts rising all along + 2 followers barely moving): every one of them keeps rising;
//   20 fakers, each alone in its store, racing (faster than any scout) and then flat for good;
//   20 quiet listings alone in their stores.
function world() {
  const pool = {};
  const items = {};
  let n = 0;
  const add = (shop, title, f) => { const id = String(1_000_000 + n++); pool[id] = { id, shop, title, first: day(0) }; items[id] = series(f); };
  for (let s = 0; s < 10; s++) {
    add(`4409${s}77310`, "jelly bag charm", (i) => 40 * 1.12 ** i);
    add(`4409${s}77310`, "jelly bag charm", (i) => 40 * 1.12 ** i);
    add(`4409${s}77310`, "felt coaster set", (i) => 40 * 1.01 ** i + i * 3);
    add(`4409${s}77310`, "felt coaster set", (i) => 40 * 1.01 ** i + i * 3);
  }
  for (let s = 0; s < 20; s++) add(`5518${s}66421`, `racing toy ${s} thing`, (i) => (i < 12 ? 40 * 1.25 ** i : 40 * 1.25 ** 12));
  for (let s = 0; s < 20; s++) add(`6627${s}55532`, `quiet lamp ${s} item`, () => 60);
  return { pool, items };
}
const TODAY = day(N + 1);

test("the planted store effect: a rule that reads the store finds what the simple ranking misses", () => {
  const { pool, items } = world();
  const rows = edgeRun(pool, items, TODAY, { h: 3 });
  assert.ok(rows.length >= 8, `enough mornings tested (${rows.length})`);
  // On mornings when the fakers still race, the ranking's top is fakers that stop; the store rule picks the hot stores.
  const t = edgeTotals(rows);
  assert.ok(t.store.rate > t.ranking.rate, `store ${t.store.rate}% > ranking ${t.ranking.rate}%`);
  assert.ok(t["ranking-if-store"].rate >= t.ranking.rate);
  const v = edgeVerdict(rows);
  assert.ok(v.chosen && v.chosen !== "ranking");
  assert.ok(rows.every((r) => r.withStore >= 40), "the hot stores' listings carry their neighbours' pace");
});

test("no morning sees its future: changing readings after d + h + slack leaves morning d as it was", () => {
  const { pool, items } = world();
  const before = edgeRun(pool, items, TODAY, { h: 3 });
  const d = before[0].d;
  const cut = Date.parse(`${d}T00:00:00Z`) + 5 * 86_400_000;
  const changed = Object.fromEntries(Object.entries(items).map(([id, s]) => [id, s.map(([dd, o]) => [dd, Date.parse(`${dd}T00:00:00Z`) > cut ? o * 7 + 3 : o])]));
  const after = edgeRun(pool, changed, TODAY, { h: 3 });
  assert.deepEqual(after.find((r) => r.d === d), before[0]);
});

test("a listing first seen after a morning is never its neighbour that morning", () => {
  const { pool, items } = world();
  const id = Object.keys(pool)[0];
  const late = { ...pool, [id]: { ...pool[id], first: day(20) } };
  const nb = neighboursAt(late, items, day(10));
  assert.equal(nb.paces.has(id), false);
  assert.equal(neighboursAt(pool, items, day(10)).paces.has(id), true);
});

test("the runner prints totals only: never an item, a store or a name", () => {
  const { pool, items } = world();
  const rows = edgeRun(pool, items, TODAY, { h: 3 });
  const text = verdictLines("3 days", rows, edgeVerdict(rows)).join("\n");
  for (const [id, e] of Object.entries(pool)) {
    assert.doesNotMatch(text, new RegExp(id));
    assert.doesNotMatch(text, new RegExp(`\\b${e.shop}\\b`));
  }
  assert.doesNotMatch(text, /jelly|coaster|racing|lamp/);
  assert.equal(RULES[0].id, "ranking", "the simple ranking is the yardstick of every morning");
});
