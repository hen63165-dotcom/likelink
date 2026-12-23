// 🪞 The echo lab (radar-v3/lib/echoLab.js): the 30-day window's leaving orders, rebuilt from readings only.
import test from "node:test";
import assert from "node:assert/strict";
import { ECHO, countAt, dayNum, dayStr, echoMorning, echoVerdict, fisherP, inflowOf, readingsOf, reached, scoresAt, signP } from "../radar-v3/lib/echoLab.js";

const day = (n) => dayStr(dayNum("2026-11-01") + n);
// A series from true daily inflow: C(d) = the sum of the last 30 days' inflow.
const seriesFrom = (inflow, from = 30) => inflow.map((_, i) => (i < from ? null : [day(i), inflow.slice(i - 29, i + 1).reduce((a, b) => a + b, 0)])).filter(Boolean);

test("the rules are fixed: 30-day window, top 20, the duel's lines", () => {
  assert.deepEqual([ECHO.window, ECHO.k, ECHO.minOrders, ECHO.lines[3], ECHO.lines[7]], [30, 20, 10, 10, 25]);
});

test("readings are sorted, one a day, and never past the morning", () => {
  const rows = readingsOf([["2026-12-03", 5], ["2026-12-01", 3], ["2026-12-03", 7], ["2026-12-09", 9]], dayNum("2026-12-05"));
  assert.deepEqual(rows.map((r) => r[1]), [3, 7]);
  assert.equal(countAt(rows, dayNum("2026-12-02")), 5, "a straight line between two readings");
  assert.equal(countAt(rows, dayNum("2026-12-04")), null, "never beyond the last reading");
});

test("the inflow rebuilt from the readings is the true inflow once a month of readings exists", () => {
  const inflow = Array.from({ length: 80 }, (_, i) => (i === 40 ? 60 : 2)); // a sale day on day 40
  const s = seriesFrom(inflow);
  const rows = readingsOf(s);
  const A = inflowOf(rows);
  // Inflow over days 61..70 (all 2 a day) rebuilt exactly, although the window still held the sale day.
  assert.equal(Math.round(A(dayNum(day(70))) - A(dayNum(day(60)))), 20);
});

test("a sale day a month ago: the echo sees the fall the simple ranking cannot", () => {
  const sale = Array.from({ length: 80 }, (_, i) => (i >= 38 && i <= 40 ? 40 : 3)); // a 3-day sale, days 38–40
  const quiet = Array.from({ length: 80 }, () => 3);
  const d = day(67); // the sale days leave the window on days 68–70
  const a = scoresAt(seriesFrom(sale), d, 3), b = scoresAt(seriesFrom(quiet), d, 3);
  assert.equal(a.informed, true);
  assert.ok(Math.abs(a.ranking - b.ranking) < 1e-9, "the same weekly pace: flat for both");
  assert.ok(a.echo < b.echo - 0.3, "the echo expects the sale's orders to leave");
  assert.ok(Math.abs(a.inflow - (3 * 3) / a.c) < 1e-9);
});

test("a morning sees nothing after it", () => {
  const base = Array.from({ length: 80 }, () => 3);
  const s = seriesFrom(base);
  const before = scoresAt(s, day(60), 3);
  const changed = s.map((r) => (r[0] > day(60) ? [r[0], r[1] * 9] : r));
  assert.deepEqual(scoresAt(changed, day(60), 3), before);
});

test("the hit is the duel's own; a thin morning writes nothing", () => {
  assert.equal(reached(10, 11, 10), true);
  assert.equal(reached(10, 10, 10), false);
  assert.equal(reached(5, 5.5, 10), false, "at least one more order");
  assert.equal(echoMorning({ a: seriesFrom(Array.from({ length: 80 }, () => 3)) }, day(60), 3), null);
});

test("the verdict: mornings against the simple ranking, a lead only when significant", () => {
  const row = (r, e) => ({ d: "x", n: 100, base: 10, informed: 100, sides: { ranking: { hits: r, of: 20 }, echo: { hits: e, of: 20 }, inflow: { hits: r, of: 20 } } });
  const v = echoVerdict([row(5, 9), row(4, 8), row(6, 10), row(5, 9), row(3, 9), row(4, 7)]);
  assert.deepEqual([v.sides.echo.won, v.sides.echo.lost], [6, 0]);
  assert.equal(v.sides.echo.leads, true);
  assert.equal(v.sides.inflow.leads, false);
  assert.equal(echoVerdict([row(5, 6), row(5, 4)]).sides.echo.leads, false, "one morning each way is no lead");
  assert.equal(signP(6, 0).toFixed(4), "0.0313");
  assert.ok(fisherP(10, 20, 2, 20) < 0.02);
});
