// The edge loop (src/lib/radar/edgeLoop.js): memory, learning and prediction measured as one mechanism, beside the
// frozen radars. It must never see a morning's future, say "proven" only by the bar written in advance, and tell
// what IS in Hebrew.
import { test } from "node:test";
import assert from "node:assert/strict";
import { EDGE, edgeReading, edgeHtml, signTest, walkForward, rowsOf } from "../src/lib/radar/edgeLoop.js";

const COLS = ["horizon", "day", "item", "orders", "pacePerDay", "modelChancePct", "rankingChancePct", "ordersAfter", "grew", "radarLowWeekPct", "learnChancePct", "confirmedPacePerDay", "noiseZ", "lpsChancePct"];
const day = (i) => new Date(Date.parse("2026-11-17T00:00:00Z") + i * 864e5).toISOString().slice(0, 10);
/** A synthetic market: `signal` decides growth; the ranking reads pace only. */
function market({ days = 24, per = 120, seed = 7, signalWins = true } = {}) {
  let s = seed; const rnd = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
  const cases = [];
  for (let d = 0; d < days; d++) for (let n = 0; n < per; n++) {
    const orders = 20 + Math.floor(rnd() * 400), pace = rnd() * orders * 0.05, z = rnd() * 6 - 1;
    const p = signalWins ? (z > 3.5 ? 0.8 : 0.03) : (pace > 15 ? 0.6 : 0.03);
    cases.push([3, day(d), `${1005000000000000 + d * 1000 + n}`, orders, pace, 0, 0, 0, rnd() < p ? 1 : 0, 0, 0, pace, z, 0]);
  }
  return { at: day(days), columns: COLS, cases };
}

test("the loop never sees a morning's future: changing later outcomes leaves earlier mornings as they were", () => {
  const f = market();
  const before = walkForward(rowsOf(f, 3), 3);
  const g = structuredClone(f);
  for (const c of g.cases) if (c[1] >= day(20)) c[8] = 1 - c[8];
  const after = walkForward(rowsOf(g, 3), 3);
  // A morning d uses only cases graded by d (case day + 3 ≤ d): mornings up to day 22 cannot change… but their
  // own pool's outcome is the score, so compare only the picks' scores of mornings before day 20.
  const early = (m) => m.filter((x) => x.d < day(20)).map((x) => [x.d, x.loop, x.short, x.ranking]);
  assert.deepEqual(early(after), early(before));
  for (const m of before) assert.ok(m.memoryDays >= EDGE.minKnownDays);
});

test("proven only by the bar: a learnable signal beats the ranking; a pace market does not", () => {
  const win = edgeReading(market({ signalWins: true }), { rules: { ...EDGE, horizons: [3] } }).horizons[3];
  assert.equal(win.learning.proven, true, JSON.stringify(win.learning));
  assert.equal(win.verdict, "ADVANTAGE_PROVEN");
  const flat = edgeReading(market({ signalWins: false }), { rules: { ...EDGE, horizons: [3] } }).horizons[3];
  assert.equal(flat.learning.proven, false, "when pace is all there is, learning cannot beat the ranking");
  assert.notEqual(flat.verdict, "ADVANTAGE_PROVEN");
});

test("the sign test and an empty file", () => {
  assert.equal(signTest(0, 0), 1);
  assert.ok(Math.abs(signTest(6, 0) - 0.03125) < 1e-9);
  assert.ok(Math.abs(signTest(4, 2) - 0.6875) < 1e-9);
  const r = edgeReading({});
  assert.equal(r.verdict, "NOT_PROVEN");
  assert.equal(r.horizons[3].mornings, 0);
});

test("the page: static, canonical on likelink.ai, what IS in Hebrew, the bar printed", () => {
  const html = edgeHtml(edgeReading(market()));
  assert.doesNotMatch(html, /<script/);
  assert.match(html, /<link rel="canonical" href="https:\/\/likelink\.ai\/edge">/);
  assert.match(html, /p של 0\.05 או פחות/);
  const he = html.replace(/<[^>]+>/g, " ").replace(/class="en"[\s\S]*$/, "");
  assert.doesNotMatch(he, /(^|[\s(])(לא|אין|ללא)([\s,.)]|$)/);
});

test("the listing's own memory is built only from outcomes graded by that case's own morning", async () => {
  const { withItemMemory } = await import("../src/lib/radar/edgeLoop.js");
  const rows = [
    { d: "2026-11-01", it: "a", y: 1 }, { d: "2026-11-02", it: "a", y: 0 },
    { d: "2026-11-04", it: "a", y: 1 }, { d: "2026-11-05", it: "a", y: 0 },
  ];
  const m = withItemMemory(rows, 3);
  assert.deepEqual(m.map((r) => [r.mn, r.mh]), [[0, 0], [0, 0], [1, 1], [2, 1]]);
  const r = edgeReading(market());
  assert.ok("item_memory" in r.horizons[3] && "learning_curve" in r.horizons[3]);
});
