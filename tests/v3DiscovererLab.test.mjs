// 🔭 The discoverers lab (radar-v3/lib/discovererLab.js; the owner, 17.12): does a store whose earlier new
// listings took off pick the next takeoff before its orders show it? These tests pin that the lab finds a
// planted discoverer effect the simple ranking misses, that a store's record never holds an outcome the
// morning could not know, and that the runner prints totals only.
import test from "node:test";
import assert from "node:assert/strict";
import { DISC, discovererRun, discovererVerdict, recordsAt, tookOff } from "../radar-v3/lib/discovererLab.js";
import { verdictLines } from "../scripts/radar-v3/discoverer-eval.mjs";

const D0 = Date.parse("2026-11-01T00:00:00Z");
const day = (i) => new Date(D0 + i * 86_400_000).toISOString().slice(0, 10);
const N = 40;

// Discoverer stores list a new product every 2 days: quiet for 4 days, then it takes off.
// Racer stores list products that race for 3 days, then go flat for good (the simple ranking's favourite).
// Plain stores list products that barely move.
function world() {
  const pool = {}; const items = {}; let n = 0;
  const add = (shop, start, f) => {
    const id = String(2_000_000 + n++);
    pool[id] = { id, shop, title: `thing ${n}`, first: day(start) };
    items[id] = Array.from({ length: N - start }, (_, i) => [day(start + i), Math.round(f(i))]);
  };
  for (let t = 0; t < N - 8; t += 2) {
    for (let s = 0; s < 6; s++) add(`7100${s}`, t, (i) => (i < 4 ? 20 + i : 20 * 1.6 ** (i - 3)));
    for (let s = 0; s < 6; s++) add(`8200${s}`, t, (i) => (i < 3 ? 20 * 1.2 ** i : 20 * 1.2 ** 3));
    for (let s = 0; s < 6; s++) add(`9300${s}`, t, (i) => 30 + i * 0.2);
  }
  return { pool, items };
}
const TODAY = day(N);

test("tookOff reads a listing from its own first reading only", () => {
  const s = [[day(0), 20], [day(3), 45]];
  assert.equal(tookOff(s, day(0), 3), true);
  assert.equal(tookOff([[day(0), 20], [day(3), 35]], day(0), 3), false);
  assert.equal(tookOff([[day(0), 20]], day(0), 3), null);
});

test("a store's record on a morning holds only outcomes known before it", () => {
  const { pool, items } = world();
  const d = day(25), h = 7;
  const a = recordsAt(pool, items, d, h);
  // Change every reading after the morning: the record must not move.
  const later = Object.fromEntries(Object.entries(items).map(([id, s]) => [id, s.map(([dd, v]) => [dd, dd > d ? v * 50 : v])]));
  const b = recordsAt(pool, later, d, h);
  assert.equal(a.graded, b.graded);
  assert.equal(a.base, b.base);
  for (const [shop, s] of a.stores) assert.equal(b.stores.get(shop).hits, s.hits, shop);
  assert.ok(a.stores.get("71000").proven, "a discoverer store is proven by its record");
  assert.ok(!a.stores.get("82000").proven, "a racer store is not");
});

test("the planted discoverer effect: the record finds the takeoffs the simple ranking misses", () => {
  const { pool, items } = world();
  const rows = discovererRun(pool, items, TODAY, { h: 7, line: 100, rules: { ...DISC, minPool: 20 } });
  assert.ok(rows.length >= 6, `mornings tested (${rows.length})`);
  const v = discovererVerdict(rows);
  assert.ok(v.late["proven-first"].rate > v.late.ranking.rate, "proven discoverers first beats the ranking");
  assert.ok(v.provenAll.proven.rate > v.provenAll.rest.rate);
  assert.ok(v.provenAll.p !== null && v.provenAll.p < 0.05);
});

test("the runner prints totals only, never an item or a store", () => {
  const { pool, items } = world();
  const v = discovererVerdict(discovererRun(pool, items, TODAY, { h: 7, line: 100, rules: { ...DISC, minPool: 20 } }));
  const text = verdictLines("7 days, doubled", v).join("\n");
  assert.doesNotMatch(text, /2000\d{3}|7100\d|8200\d|9300\d/);
  assert.match(text, /proven discoverers/);
});
