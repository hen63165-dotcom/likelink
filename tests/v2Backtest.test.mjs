// 🔁⚖️ V2's walk-forward backtest and calibration (radar-v2/lib/backtest.js, calibrate.js): no day
// sees its future; weights change only when they beat the ones in use on later days.
import test from "node:test";
import assert from "node:assert/strict";
import { addDays } from "../radar-v2/lib/config.js";
import { CALIBRATE, calibrateHorizon, fitLogistic, logLoss, weightsLines } from "../radar-v2/lib/calibrate.js";
import { FEATURES, PRIOR } from "../radar-v2/lib/score.js";
import { walkForward } from "../radar-v2/lib/backtest.js";
import { resolveEntities } from "../radar-v2/lib/entities.js";

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const day = (n) => addDays("2026-11-01", n);
function market(n = 300, days = 26, seed = 3) {
  const r = rng(seed); const items = {}; const pool = {};
  for (let i = 0; i < n; i++) {
    const id = String(1005000002000 + i);
    let o = Math.round(30 + r() * 2000); const g = -0.01 + r() * 0.06;
    const s = [];
    for (let d = 0; d < days; d++) { s.push([day(d), o]); o = Math.max(1, Math.round(o * Math.exp(g + (r() - 0.5) * 0.05))); }
    items[id] = s;
    pool[id] = { id, title: `listing ${i}`, category: ["a", "b", "c"][i % 3], price: 10, orders: s.at(-1)[1] };
  }
  return { items, pool };
}

test("the logistic fit finds the signal it was given", () => {
  const r = rng(9); const X = []; const y = [];
  for (let i = 0; i < 2000; i++) { const x = FEATURES.map(() => r() * 2 - 1); X.push(x); y.push(r() < 1 / (1 + Math.exp(-(3 * x[0] - 2 * x[5]))) ? 1 : 0); }
  const m = fitLogistic(X, y);
  assert.ok(m.w.low > 1.5 && m.w.size < -1, JSON.stringify(m.w));
  assert.ok(logLoss(m, X, y) < logLoss(PRIOR, X, y));
});

test("new weights only when better on the later days, else the ones in use stay", () => {
  const few = calibrateHorizon([{ d: day(0), ex: [{ id: "x", x: FEATURES.map(() => 0), y: 1 }] }], 7, day(10));
  assert.equal(few.adopt, false);
  assert.equal(few.why, "not_enough_outcomes");
  assert.equal(few.weights, PRIOR);
  const r = rng(4);
  const byDay = Array.from({ length: 8 }, (_, k) => ({ d: day(k), ex: Array.from({ length: 80 }, (_, i) => { const x = FEATURES.map(() => r() * 2 - 1); return { id: `${k}-${i}`, x, y: r() < 1 / (1 + Math.exp(-4 * x[2])) ? 1 : 0 }; }) }));
  const c = calibrateHorizon(byDay, 7, day(9));
  assert.equal(c.adopt, true, JSON.stringify(c.check));
  assert.match(c.weights.version, /^fit-7-2026-11-10-[0-9a-f]{8}$/);
  assert.ok(c.check.later.lossFit < c.check.later.lossNow);
  const lines = weightsLines({ 7: c.weights, 14: PRIOR });
  assert.equal(lines.length, 2 * (2 + FEATURES.length));
  assert.ok(lines.includes("w|14|version|prior-1"));
  assert.ok(CALIBRATE.minExamples > 0);
});

test("the walk-forward: same pool and days for every contender, and no day sees its future", () => {
  const { items, pool } = market();
  const { registry } = resolveEntities({}, pool, { today: day(25) });
  const bt = walkForward(registry, { items, pool }, 7);
  assert.ok(bt.days > 3, JSON.stringify({ days: bt.days, why: bt.why }));
  assert.ok(bt.to <= addDays(day(25), -7));
  for (const r of bt.daily) assert.ok(r.prior.of <= 20 && r.rank.of <= 20 && r.random.of <= 20);
  assert.ok(bt.random.rate !== null && bt.base.rate !== null);
  // Change everything after a cut: every day whose due date is before the cut keeps its picks' grades.
  const cut = day(20);
  const changed = Object.fromEntries(Object.entries(items).map(([id, s]) => [id, s.map(([d, v]) => [d, d > cut ? v * 4 : v])]));
  const bt2 = walkForward(registry, { items: changed, pool }, 7);
  const early = bt.daily.filter((x) => addDays(x.d, 7 + 3) <= cut);
  assert.ok(early.length >= 3, `compared ${early.length} days`);
  for (const r of early) {
    const s = bt2.daily.find((x) => x.d === r.d);
    assert.deepEqual({ p: s.prior, k: s.rank, w: s.weights, base: s.base }, { p: r.prior, k: r.rank, w: r.weights, base: r.base }, r.d);
  }
});
