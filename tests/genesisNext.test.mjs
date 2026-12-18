// EXP-011, GENESIS NEXT (research/lib/genesisNext.mjs): no future data, once-per-listing counting, a choice made on
// development only, every decision criterion, and the protocol pinned by EXP-011.json.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { featuresOf, fitLogistic, nextLists, genesisNext, once, decide, capTrain, GN, repeatDiagnosis } from "../research/lib/genesisNext.mjs";
import { firstSeen } from "../research/lib/winnerStudy.js";

const addDays = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
function memory(days = 40, n = 120, seed = 7) {
  let s = seed; const rnd = () => ((s = Math.imul(s, 1103515245) + 12345 >>> 0) / 2 ** 32);
  const byDay = {};
  const growth = Array.from({ length: n }, () => (rnd() < 0.15 ? 1.12 : 1.01));
  const start = Array.from({ length: n }, () => 10 + Math.floor(rnd() * 200));
  for (let t = 0; t < days; t++) {
    const d = addDays("2026-11-01", t), o = {}, p = {};
    for (let i = 0; i < n; i++) { if (rnd() < 0.1) continue; o[String(1000000 + i)] = Math.round(start[i] * growth[i] ** t); p[String(1000000 + i)] = 20 + (i % 30); }
    byDay[d] = { o, p };
  }
  return byDay;
}

test("features read only days on or before d", () => {
  const m = memory();
  const d = "2026-11-20", id = "1000003";
  const a = featuresOf(m, id, d);
  const later = structuredClone(m);
  for (const x of Object.keys(later)) if (x > d) for (const k of Object.keys(later[x].o)) later[x].o[k] = 999999;
  assert.deepEqual(featuresOf(later, id, d), a);
});

test("a morning's lists never change when only later readings change (training sees outcomes dated before d only)", () => {
  const m = memory();
  const d = "2026-11-22";
  const first = firstSeen(m), memStart = "2026-11-01";
  const a = nextLists(m, d, { first, memStart });
  const later = structuredClone(m);
  for (const x of Object.keys(later)) if (x > addDays(d, 7)) for (const k of Object.keys(later[x].o)) later[x].o[k] += 5;
  const b = nextLists(later, d, { first: firstSeen(later), memStart });
  assert.deepEqual(b.lists, a.lists);
});

test("the look back trains each morning only on mornings whose outcome day is before it", () => {
  const r = genesisNext(memory(36));
  for (const e of r.evals) {
    const matured = r.evals.filter((x) => addDays(x.d, 7) < e.d).reduce((s, x) => s, 0);
    assert.ok(e.trainRows >= matured);
  }
  const firstMorning = r.evals[0];
  assert.equal(firstMorning.trainRows, 0);
  assert.equal(firstMorning.picks.learn, null, "no model before any outcome is known");
});

test("once-per-listing counts a repeated pick once, at its first graded appearance", () => {
  const p = (id, win) => ({ id, on: true, win, added: win ? 20 : 1, price: 10 });
  const list = [{ d: "2026-11-01", picks: { a: [p("1", true), p("2", false)] } }, { d: "2026-11-02", picks: { a: [p("1", true), p("1", true), p("3", false)] } }];
  const t = once(list, "a");
  assert.equal(t.listings, 3); assert.equal(t.hits, 1); assert.equal(t.graded, 5); assert.ok(Math.abs(t.repeat - 5 / 3) < 1e-9);
  assert.equal(t.ordersAdded, 22); assert.equal(t.shekelsAdded, 220);
});

test("the choice reads development only; changing evaluation never changes it", () => {
  const r = genesisNext(memory(38));
  const half = Math.floor(r.evals.length / 2);
  const dev = r.evals.slice(0, half), testHalf = r.evals.slice(half);
  const flipped = testHalf.map((e) => ({ ...e, picks: Object.fromEntries(Object.entries(e.picks).map(([k, v]) => [k, v && v.map((x) => ({ ...x, win: !x.win }))])) }));
  assert.equal(decide(dev, flipped).chosen, decide(dev, testHalf).chosen);
});

test("PROVEN needs every criterion; one unmet criterion is NOT_PROVEN", () => {
  const mk = (d, k, n, hits, off = 0) => Array.from({ length: n }, (_, i) => ({ id: `${k}${d}${i + off}`, on: true, win: i < hits, added: i < hits ? 10 : 0, price: 1 }));
  const morningOf = (d, spec) => ({ d, picks: Object.fromEntries(Object.entries(spec).map(([k, [n, h]]) => [k, mk(d, k, n, h)])) });
  const base = { radar: [20, 2], radarFresh: [20, 2], momentum3: [20, 2], z: [20, 2], random: [20, 0] };
  const strong = { ...base, accel: [20, 12] };
  for (const k of ["steady", "learn", "learnSteady", "accelFresh", "steadyFresh", "learnFresh", "learnSteadyFresh"]) strong[k] = [20, 1];
  const days = Array.from({ length: 8 }, (_, i) => addDays("2026-11-01", i));
  const dev = days.slice(0, 4).map((d) => morningOf(d, strong)), ev = days.slice(4).map((d) => morningOf(d, strong));
  const r = decide(dev, ev);
  assert.equal(r.chosen, "accel");
  assert.equal(r.criteria.lift.met, true); assert.equal(r.criteria.strong.met, true); assert.equal(r.criteria.periods.met, true); assert.equal(r.criteria.coverage.met, true);
  assert.equal(r.criteria.lead.met, false, "different listings: no lead measured");
  assert.equal(r.verdict, "NOT_PROVEN");
});

test("the negative cap keeps every positive and is blind to outcomes among negatives", () => {
  const rows = Array.from({ length: 50 }, (_, i) => ({ y: i < 5 ? 1 : 0, h: (i * 2654435761) >>> 0, x: [i] }));
  const c = capTrain(rows, 10);
  assert.equal(c.filter((r) => r.y).length, 5);
  assert.equal(c.filter((r) => !r.y).length, 10);
});

test("the logistic fit separates a clear signal", () => {
  const X = [], y = [];
  for (let i = 0; i < 400; i++) { const v = (i % 20) / 20; X.push([v, (i * 7) % 13]); y.push(v > 0.6 ? 1 : 0); }
  const f = fitLogistic(X, y);
  assert.ok(f([0.9, 3]) > f([0.1, 3]));
});

test("the repeat diagnosis counts distinct listings and repeat factors", () => {
  const g = (ids, hit) => ({ graded: ids.length, hits: hit.length, gradedIds: ids, hitIds: hit });
  const evals = [{ d: "2026-11-01", grades: { genesis: g(["a", "b"], ["a"]), radar: g(["a", "c"], []) } }, { d: "2026-11-02", grades: { genesis: g(["a", "b"], ["a"]), radar: g(["c"], []) } }];
  const r = repeatDiagnosis(evals, { from: "2026-11-01", to: "2026-11-30", sides: ["genesis", "radar"] });
  assert.equal(r.sides.genesis.distinct, 2); assert.equal(r.sides.genesis.repeat, 2); assert.equal(r.sides.genesis.hitRepeat, 2); assert.equal(r.overlapGenesisRadar, 1);
});

test("EXP-011.json pins the protocol block of genesisNext.mjs", () => {
  const src = readFileSync(new URL("../research/lib/genesisNext.mjs", import.meta.url), "utf8");
  const exp = JSON.parse(readFileSync(new URL("../research/experiments/EXP-011.json", import.meta.url), "utf8"));
  assert.equal(createHash("sha256").update(src.slice(0, src.indexOf("import {"))).digest("hex"), exp.protocol_sha256);
  assert.equal(GN.version, "genesis-next-1");
});
