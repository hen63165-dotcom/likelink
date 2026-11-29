// 📈🎯 V2's score, picks and grades (radar-v2/lib/score.js, predict.js): measured facts only, a
// past day never sees a later reading, the same rule grades every contender, unread is never counted.
import test from "node:test";
import assert from "node:assert/strict";
import { V2, addDays } from "../radar-v2/lib/config.js";
import { FEATURES, PRIOR, keptOut, marketGap, scoreEntities, velocityAt, windowOf } from "../radar-v2/lib/score.js";
import { gradeAll, gradeArrival, gradeGrowth, pickDay, recordOf, sheetLines, worldQueue } from "../radar-v2/lib/predict.js";
import { resolveEntities } from "../radar-v2/lib/entities.js";

const day = (n) => addDays("2026-11-16", n);
function market(n = 60, days = 15) {
  const items = {}; const pool = {};
  for (let i = 0; i < n; i++) {
    const id = String(1005000001000 + i);
    const g = (i % 6) / 100; // 0%…5% a day
    items[id] = Array.from({ length: days }, (_, d) => [day(d), Math.round((50 + i * 9) * Math.exp(g * d))]);
    pool[id] = { id, title: `gadget type ${i} portable`, category: "home", price: 15, orders: items[id].at(-1)[1], shop: String(800 + (i % 20)) };
  }
  return { items, pool };
}

test("velocity on a day uses only the readings up to that day", () => {
  const { items } = market();
  const id = Object.keys(items)[5];
  const v = velocityAt([id], items, day(10));
  assert.ok(v.pace > 0 && v.low !== null && v.span >= 3);
  const later = { [id]: items[id].map(([d, x]) => [d, d > day(10) ? x * 9 : x]) };
  assert.deepEqual(velocityAt([id], later, day(10)), v, "a later reading changes nothing on an earlier day");
  assert.equal(velocityAt([id], items, "2026-11-01"), null, "nothing read yet");
});

test("hard filters and windows, in what-IS terms", () => {
  const base = { vel: { orders: 500, low: 12, pace: 30, acc: 0.1 }, world: null, supply: null };
  assert.equal(keptOut(base), null);
  assert.equal(keptOut({ ...base, vel: { ...base.vel, orders: 5 } }), "small");
  assert.equal(keptOut({ ...base, supply: { n: 2500 } }), "saturated");
  assert.equal(keptOut({ ...base, world: { state: "KNOWN" } }), "world_known");
  assert.equal(keptOut({ ...base, vel: { ...base.vel, low: -3 } }), "noise");
  assert.equal(keptOut({ ...base, vel: { ...base.vel, acc: -0.4, pace: -2 } }), "fading");
  assert.equal(windowOf({ world: { measured: 40, state: "FIRST_SIGNS" } }), "ARBITRAGE");
  assert.equal(windowOf({ world: { measured: 40, state: "WORLD_QUIET" } }), "EARLY");
  assert.equal(windowOf({ world: null }), "UNMEASURED");
  const gap = marketGap({ world: { d: day(1), measured: 40, searched: 2, where: ["us", "kr"], state: "FIRST_SIGNS" } });
  assert.deepEqual(gap.sources, ["kr", "us"]);
  assert.equal(gap.quiet, 38);
  assert.equal(PRIOR.version, "prior-1");
  assert.equal(Object.keys(PRIOR.w).length, FEATURES.length, "the prior names every feature");
});

test("the day's sheet: V2, the simple ranking and chance, k each per horizon, from one pool", () => {
  const { items, pool } = market();
  const { registry } = resolveEntities({}, pool, { today: day(14) });
  const scored = scoreEntities(registry, day(14), { items, pool });
  const { picks } = pickDay(scored, day(14), { items });
  for (const h of V2.horizons) for (const c of ["v2", "rank", "random"]) assert.equal(picks.filter((p) => p.kind === "g" && p.h === h && p.c === c).length, V2.k, `${h} ${c}`);
  const top = picks.filter((p) => p.kind === "g" && p.h === 7 && p.c === "rank");
  const paces = top.map((p) => scored.find((f) => f.id === p.e).vel.pace);
  assert.deepEqual(paces, [...paces].sort((a, b) => b - a), "the ranking is the fastest pace first");
  assert.deepEqual(pickDay(scored, day(14), { items }).picks, picks, "deterministic (chance is the day's hash order)");
  assert.ok(picks.every((p) => p.kind !== "g" || p.base > 0), "every growth claim carries its sealed base");
  const twins = picks.filter((p) => p.kind === "g" && p.h === 7 && p.c === "twin");
  assert.equal(twins.length, V2.k, "every V2 pick has its twin (the synthetic control)");
  const v2ids = new Set(picks.filter((p) => p.kind === "g" && p.h === 7 && p.c === "v2").map((p) => p.e));
  assert.ok(twins.every((t) => !v2ids.has(t.e) && v2ids.has(t.of)), "a twin is a product V2 did not pick, paired with one it did");
  assert.equal(new Set(twins.map((t) => t.e)).size, twins.length, "each twin once");
  const lines = sheetLines(picks, "g7");
  assert.equal(lines.length, 4 * V2.k);
  assert.ok(lines.every((l) => /^g\|7\|(v2|rank|random|twin)\|lk_[a-z2-9]{10}\|[\d,]+\|\d+\|\d{4}-\d{2}-\d{2}(\|of=lk_[a-z2-9]{10})?$/.test(l)), "item numbers and counts only");
  assert.ok(!lines.some((l) => /s=|score/.test(l)), "the black box: no score is sealed in the public text");
  const v2lines = lines.filter((l) => l.startsWith("g|7|v2|")).map((l) => l.split("|")[3]);
  assert.deepEqual(v2lines, [...v2lines].sort(), "V2's order is never in the sheet: sorted by product id");
});

test("growth grades: the store's orders on the due day, the same rule for all; unread waits, then is never counted", () => {
  const id = "1005009";
  const items = { [id]: [[day(0), 100], [day(7), 130]] };
  const p = { d: day(0), h: 7, due: day(7), basket: [id], base: 100 };
  assert.equal(gradeGrowth(p, items, day(6)), null, "not due");
  assert.equal(gradeGrowth(p, items, day(7)).r, "HIT", "+30% ≥ 25%");
  assert.equal(gradeGrowth(p, { [id]: [[day(0), 100], [day(7), 120]] }, day(7)).r, "MISS");
  const none = { [id]: [[day(0), 100]] };
  assert.equal(gradeGrowth(p, none, day(9)), null, "waits for the reading within the grace days");
  assert.equal(gradeGrowth(p, none, day(11)).r, "UNREAD");
  const st = gradeAll({ open: [{ ...p, id: "x", kind: "g", c: "v2" }], graded: [], totals: {} }, { items: none }, day(11));
  const rec = recordOf(st);
  const row = rec.find((r) => r.kind === "g" && r.h === 7);
  assert.equal(row.v2.graded, 0, "an unread claim is never a hit or a miss");
  assert.equal(row.v2.unread, 1);
});

test("arrival grades: Google's suggestions in three countries by the due day; the lead in days; the first country per market", () => {
  const p = { d: day(0), h: 14, due: day(14), phrase: "cloud lamp", base: { searched: 1, measured: 40, state: "FIRST_SIGNS", where: ["us"] } };
  const hist = [{ d: day(3), s: "FIRST_SIGNS", k: 2, m: 40, w: ["us", "gb"] }, { d: day(9), s: "SPREADING", k: 4, m: 41, w: ["us", "gb", "ca", "au"] }];
  const g = gradeArrival(p, hist, day(9));
  assert.equal(g.r, "HIT");
  assert.equal(g.lead, 9);
  assert.equal(gradeArrival(p, [hist[0]], day(10)), null, "quiet so far, not due");
  assert.equal(gradeArrival(p, [{ d: day(13), s: "FIRST_SIGNS", k: 2, m: 40, w: [] }], day(14)).r, "MISS");
  assert.equal(gradeArrival(p, [], day(18)).r, "UNREAD");
  const st = gradeAll({ open: [{ ...p, id: "a", kind: "a", c: "v2" }], graded: [] }, { world: { "cloud lamp": hist } }, day(9));
  assert.deepEqual(st.graded[0].markets, { gb: day(3), ca: day(9), au: day(9) });
  assert.deepEqual(worldQueue([{ ...p, kind: "a" }], { "cloud lamp": [{ d: day(1) }] }, day(5)), ["cloud lamp"], "read again every 3 days");
  assert.deepEqual(worldQueue([{ ...p, kind: "a" }], { "cloud lamp": [{ d: day(4) }] }, day(5)), [], "not before");
});
