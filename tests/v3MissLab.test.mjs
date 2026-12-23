// 🩺 The miss lab (radar-v3/lib/missLab.js): the simple ranking minus its marked picks.
import test from "node:test";
import assert from "node:assert/strict";
import { MISS, MISS_RULES, dayNum, dayStr, factsAt, missRun, missVerdict, rowsOf, totalsOf } from "../radar-v3/lib/missLab.js";

const day = (n) => dayStr(dayNum("2026-12-01") + n);
const s = (vals) => vals.map((v, i) => [day(i), v]);

test("the rules are fixed before the run", () => {
  assert.deepEqual([MISS.k, MISS.minOrders, MISS.tiny, MISS.big, MISS.jumpShare, MISS.lines[3], MISS.lines[7]], [20, 10, 15, 300, 0.8, 10, 25]);
  assert.equal(MISS_RULES.length, 7);
});

test("the marks come from readings up to the morning only", () => {
  const steady = rowsOf(s([20, 22, 24, 26, 28, 30, 32, 34]));
  const f = factsAt(steady, dayNum(day(7)));
  assert.deepEqual([f.marks.fading, f.marks.oneJump, f.marks.quietDay, f.marks.tiny, f.marks.big], [false, false, false, false, false]);
  const jump = factsAt(rowsOf(s([20, 20, 20, 34, 34, 34, 34, 34])), dayNum(day(7)));
  assert.deepEqual([jump.marks.fading, jump.marks.oneJump, jump.marks.quietDay], [true, true, true]);
  assert.equal(factsAt(rowsOf(s([5, 6, 7, 8, 9, 9, 9, 9])), dayNum(day(7))), null, "under 10 orders is outside the pool");
  const later = rowsOf(s([20, 22, 24, 26, 28, 30, 32, 34, 999, 999]));
  assert.deepEqual(factsAt(later, dayNum(day(7))), f, "a morning sees nothing after it");
  assert.equal(factsAt(rowsOf(s([400, 410, 420, 430, 440, 450, 460, 470])), dayNum(day(7))).marks.big, true);
  assert.equal(factsAt(rowsOf(s([10, 10, 11, 11, 12, 12, 13, 14])), dayNum(day(7))).marks.tiny, true);
});

test("a rule's top is the ranking's order with the marked left out; the verdict is read on the later half", () => {
  const items = {};
  // 70 fast one-day jumps that then stand still (the ranking's top, all misses) and 70 steady risers that keep rising.
  for (let i = 0; i < 70; i++) items[`j${i}`] = s([20, 20, 20, 20, 20, 60, 60, 60, 60, 60, 60, 60, 60, 60, 60, 60, 60, 60]);
  for (let i = 0; i < 70; i++) items[`r${i}`] = s(Array.from({ length: 18 }, (_, d) => 20 + d * 3));
  const rows = missRun(items, day(17), 3, { back: 12 });
  assert.ok(rows.length >= 4);
  const t = totalsOf(rows);
  assert.ok(t.fading.hits > t.ranking.hits, "skipping the faded jumps finds the risers");
  const v = missVerdict(rows);
  assert.ok(MISS_RULES.includes(v.chosen));
  assert.equal(typeof v.leads, "boolean");
  assert.ok(v.marks.fading.marked > 0 && v.marks.fading.markedRate < v.marks.fading.clearRate + 1e-9 || v.marks.fading.clear === 0);
});
