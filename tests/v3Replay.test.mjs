// 🔁 The replay (radar-v3/lib/replay.js): the hunter's own rule run again on the radar's past mornings and
// graded by the readings after them. A look back, never a sealed result. These tests pin that a morning
// never sees a day after it, that a window is graded only once its readings exist, and that a grade
// compares the same listings on both ends.
import test from "node:test";
import assert from "node:assert/strict";
import { REPLAY, asOf, gradeObject, lastReading, readingAt, replayDay, replayDays, replayTables } from "../radar-v3/lib/replay.js";

const D0 = "2026-11-20";
const day = (n) => new Date(Date.parse(`${D0}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const axis = (i, n = 12) => Array.from({ length: n }, (_, k) => (k === i ? 1 : 0));

/** A spice rack three stores list from day −10 (in the band), a lamp one store lists, and a rack a fourth store lists on day +5. */
function world({ later = 70 } = {}) {
  const pool = {}; const items = {}; const vectors = {};
  const add = (id, title, vec, shop, first, series) => { pool[id] = { id, title, image: `https://ae01.alicdn.com/kf/${id}.jpg`, price: 20, category: "home", first, seen: series[series.length - 1][0], orders: series[series.length - 1][1], shop }; items[id] = series; vectors[id] = vec; };
  for (const [k, shop] of [["a1", "11"], ["a2", "12"], ["a3", "13"]]) add(k, "magnetic spice rack fridge", axis(1), shop, day(-10), [[day(-7), 20], [day(0), 30], [day(7), later], [day(14), later]]);
  add("b1", "cloud humidifier lamp desk", axis(0), "21", day(-10), [[day(-7), 60], [day(0), 60], [day(14), 61]]);
  add("a4", "magnetic spice rack fridge", axis(1), "14", day(5), [[day(5), 5], [day(14), 9]]);
  return { pool, items, vectors, noise: {}, prelaunch: {}, hauls: {}, shopWords: {} };
}

test("a morning sees only the listings first seen by then, each with its reading up to then", () => {
  const w = world();
  assert.deepEqual(readingAt(w.items.a1, day(3)), [day(0), 30]);
  assert.equal(readingAt(w.items.a1, day(-8)), null);
  const s = asOf(w, day(0));
  assert.deepEqual(Object.keys(s.pool).sort(), ["a1", "a2", "a3", "b1"]);
  assert.equal(s.pool.a1.orders, 30);
  assert.ok(Object.values(s.items).every((ser) => ser.every((r) => r[0] <= day(0))));
  assert.equal(lastReading(w), day(14));
});

test("the morning's box and its picks are the same whatever happened after it (no look ahead)", () => {
  const a = replayDay(world({ later: 70 }), day(0));
  const b = replayDay(world({ later: 31 }), day(0));
  const strip = (r) => Object.fromEntries(Object.entries(r.sides).map(([k, v]) => [k, v.map((p) => ({ key: p.key, stores: p.stores, orders: p.orders }))]));
  assert.deepEqual(strip(a), strip(b));
  assert.equal(a.band, 1, "the rack is the one object inside the band");
  assert.equal(a.sides.rank[0].key, a.sides.chance[0].key);
  assert.equal(a.sides.box.length, 0, "no door named it: never the box's call");
  // …and only the grades differ.
  assert.deepEqual([a.sides.rank[0].grades[7].grade, b.sides.rank[0].grades[7].grade], ["HIT", "MISS"]);
});

test("a grade compares the same listings on both ends, waits for its readings and never counts the unread", () => {
  const w = world({ later: 70 });
  const o = { key: "spice rack", at: day(0), members: ["a1", "a2", "a3"], centre: axis(1), stores: 3, orders: 90 };
  const g7 = gradeObject(o, w, day(7));
  assert.deepEqual([g7.grade, g7.by, g7.was, g7.now, g7.read], ["HIT", "orders", 90, 210, 3]);
  // A listing a fourth store opened after the morning is counted in the stores, never in the orders.
  assert.equal(gradeObject(o, w, day(14)).stores, 4);
  // A due day past the newest reading is open: never graded early.
  assert.equal(gradeObject(o, w, day(20), { last: lastReading(w) }).grade, "OPEN");
  // Listings never read around the due day: unread.
  assert.equal(gradeObject({ ...o, members: ["b1"] }, w, day(7)).grade, "UNREAD");
  assert.equal(gradeObject({ ...o, members: ["b1"], orders: 60, stores: 1 }, w, day(14)).grade, "MISS");
});

test("the mornings and the tables: the open and the unread are never counted", () => {
  const w = world();
  const days = replayDays(w);
  assert.equal(days[0], day(-3), "a week of pool before the first morning");
  assert.equal(days[days.length - 1], day(14 - Math.min(...REPLAY.horizons)));
  const runs = days.map((d) => replayDay(w, d));
  const t = replayTables(runs);
  assert.deepEqual(Object.keys(t), ["box", "near", "rank", "chance"]);
  for (const side of Object.values(t)) for (const hz of REPLAY.horizons) assert.ok(side[hz].graded <= side[hz].picks && side[hz].hits <= side[hz].graded && side[hz].objectHits <= side[hz].objects && side[hz].objects <= side[hz].graded);
  // The rack named on many mornings is one object.
  assert.equal(t.rank[7].objects, 1);
  // The 14-day window of a morning past day 0 has no readings yet: open, so not even a pick there.
  const late = replayDay(w, day(5));
  assert.equal(late.sides.rank[0]?.grades?.[14]?.grade ?? "OPEN", "OPEN");
});
