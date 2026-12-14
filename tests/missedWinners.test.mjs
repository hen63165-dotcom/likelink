// 🎯 Missed winners (research only, 14.12). What must hold: the population is defined by the morning's reading and
// never by an outcome; a winner nobody picked is counted; a late reading is apart from an on-time one; an
// unobservable listing is never a loss or a win; a small sample says INSUFFICIENT_EVIDENCE; the protocol's text
// is pinned by the registered experiment; and nothing of it touches an engine.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MW, missedLines, missedWinners, morningOf, wilson } from "../research/lib/missedWinners.js";
import { protocolHash } from "../scripts/research/missed-winners.mjs";
import { appendDays, emptyShard, passportAsOf, passportOf } from "../memory/lib/memory.js";

const D = "2026-12-05", T = "2026-12-12";
const days = {
  [D]: { 1: 20, 2: 50, 3: 100, 4: 9, 5: 30, 6: 40 },
  [T]: { 1: 45, 2: 60, 3: 250, 5: 70 }, // 1 doubled, 2 did not, 3 doubled (nobody picked it), 5 doubled
  "2026-12-13": { 6: 90 }, // read one day late: a late winner, apart
  "2026-12-10": { 1: 44 }, // a later sealed morning whose outcome day has not come yet
};
const ordersOf = (d) => days[d] || null;
const sheet = { d: D, sha: "x", picks: [{ side: "radar", id: "1", base: 20 }, { side: "rank", id: "2", base: 50 }, { side: "rank", id: "5", base: 30 }, { side: "radar", id: "6", base: 40 }, { side: "radar", id: "4", base: 9 }, { side: "doors", key: "moon lamp" }] };

test("one morning: the population, the winners, who picked them, who nobody picked, and what cannot be observed", () => {
  const m = morningOf(sheet, ordersOf, { h: 7, line: 100, minOrders: 10, slack: 3, today: "2026-12-20" });
  assert.deepEqual([m.state, m.target, m.population], ["GRADED", T, 5]); // listing 4 has 9 orders: outside the population
  assert.deepEqual([m.onTime, m.late, m.unobservable], [4, 1, 0]);
  assert.deepEqual([m.winners, m.winnersLate], [3, 1]);
  assert.deepEqual(m.sides.radar, { picks: 3, inPopulation: 2, graded: 1, hits: 1, unobservable: 1 }); // pick 6 was read late: not graded on time
  assert.deepEqual(m.sides.rank, { picks: 2, inPopulation: 2, graded: 2, hits: 1, unobservable: 0 });
  assert.equal(m.sides.doors, undefined, "a door's name has no item number to grade here");
  assert.deepEqual([m.missed, m.classes.MISSED_REASON_UNKNOWN, m.classes.FALSE_POSITIVE, m.classes.UNOBSERVABLE], [1, 1, 1, 1]);
  assert.equal(morningOf(sheet, ordersOf, { today: "2026-12-10" }).state, "NOT_DUE");
  assert.equal(morningOf({ d: "2026-11-01", picks: [] }, ordersOf, {}).state, "NO_BASE_READING");
});

test("all mornings: precision and recall within the population, the base rate beside them, and no claim on a small sample", () => {
  const r = missedWinners([sheet, { d: "2026-12-10", sha: "y", picks: [] }], ordersOf, { h: 7, line: 100, minOrders: 10, slack: 3, today: "2026-12-14" });
  assert.deepEqual([r.total.mornings, r.notDue, r.total.winners, r.total.onTime], [1, 1, 3, 4]);
  assert.equal(r.total.baseRate, 0.75);
  assert.deepEqual([r.sides.rank.precision, r.sides.rank.recallInPopulation, r.sides.rank.evidence], [0.5, 1 / 3, "INSUFFICIENT_EVIDENCE"]);
  const big = missedWinners([sheet], ordersOf, { h: 7, line: 100, minOrders: 10, slack: 3, minGraded: 2 });
  assert.equal(big.sides.rank.evidence, "MEASURED");
  const lines = missedLines(r).join("\n");
  assert.match(lines, /winners no side picked: 1 of 3 · why each was not picked: UNKNOWN/);
  assert.match(lines, /look back, research only/);
  assert.doesNotMatch(lines, /moon lamp/);
  assert.deepEqual(wilson(0, 0), null);
  const w = wilson(5, 10);
  assert.ok(w[0] > 0.2 && w[0] < 0.3 && w[1] > 0.7 && w[1] < 0.8);
});

test("the outcome never defines the population: a listing first read on the outcome day is not in it", () => {
  const later = { ...days, [T]: { ...days[T], 99: 500 } };
  const m = morningOf(sheet, (d) => later[d] || null, { h: 7, line: 100, minOrders: 10, slack: 3 });
  assert.equal(m.population, 5);
  assert.equal(m.winners, 3);
});

test("the registered experiment pins the protocol's text, was registered before any real run, and promotes nothing", () => {
  const exp = JSON.parse(readFileSync("research/experiments/EXP-001.json", "utf8"));
  assert.equal(exp.protocol_sha256, protocolHash(), "the protocol was changed after it was registered: register a new experiment instead");
  assert.equal(exp.registered_before_any_real_run, true);
  assert.match(exp.promotion, /^none/);
  for (const k of ["hypothesis_immutable", "population", "untouched_future_test", "baseline", "primary_metric", "minimum_meaningful_improvement", "sample_size_requirement", "stopping_rule", "acceptance_criteria"]) assert.ok(exp[k], k);
  assert.equal(MW.h, 7);
  const lib = readFileSync("research/lib/missedWinners.js", "utf8");
  assert.doesNotMatch(lib, /from "node:|fetch\(|import /, "the core is pure and imports nothing");
  const runner = readFileSync("scripts/research/missed-winners.mjs", "utf8");
  assert.doesNotMatch(runner, /release", "upload|release", "create/, "it uploads nothing");
  for (const f of ["radar-v3/lib/race.js", "scripts/radar-v3/run.mjs", "scripts/radar-v3/race.mjs", "scripts/memory/run.mjs"]) assert.doesNotMatch(readFileSync(f, "utf8"), /missedWinners|missed-winners/, `${f} does not load the research`);
});

test("point in time: the passport as of a day holds only what was read by then", () => {
  const A = "1005000000000001";
  const shard = appendDays(emptyShard("2026-12"), { "2026-12-01": { o: { [A]: 10 }, p: { [A]: 20 } }, "2026-12-05": { o: { [A]: 40 }, p: { [A]: 18 } } }).shard;
  const then = passportAsOf([shard], A, "2026-12-03");
  assert.deepEqual([then.as_of, then.daysRead, then.lastSeenByRadar, then.price.low], ["2026-12-03", 1, "2026-12-01", 20]);
  assert.deepEqual([passportOf([shard], A).daysRead, passportOf([shard], A).price.low], [2, 18]);
  assert.equal(passportAsOf([shard], A, "2026-11-30").status, "NOT_IN_MEMORY");
  assert.equal(shard.days["2026-12-05"].o[A], 40, "the memory itself is untouched");
});
