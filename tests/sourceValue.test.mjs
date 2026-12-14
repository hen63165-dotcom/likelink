// Source value and the external benchmark (research/lib/sourceValue.js; EXP-002, EXP-003; register R-05, R-07).
// What must hold: the protocols were written before any real run and are pinned by hash; one listing is one unit
// a morning; only a reading ON the target day is graded, a late one apart; a missing vote is unread, never 0; a
// small sample says INSUFFICIENT_EVIDENCE; the outside clock is reported as a band, never one number; the lines
// hold counts only; nothing of the frozen race is touched.
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { SV, externalLead, sourceLines, sourceValue, unitsOf, wilson } from "../research/lib/sourceValue.js";
import { RACE } from "../radar-v3/lib/race.js";

const sheet = (d, picks, extra = {}) => ({ d, sha: "ab".repeat(32), picks, ...extra });
const pick = (id, side, { base = 100, at7 = null, day = null, lens = undefined, door = undefined, early = false, w = {} } = {}) => ({ side, id, base, ...(lens ? { lens } : {}), ...(door ? { door } : {}), early, at: at7 === null ? {} : { 7: { d: day, orders: at7 } }, w });

test("the protocols are pinned: both experiments were registered before any real run, with this file's own hash", () => {
  const hash = createHash("sha256").update(readFileSync("research/lib/sourceValue.js", "utf8").split("export const SV")[0]).digest("hex");
  for (const id of ["EXP-002", "EXP-003"]) {
    const e = JSON.parse(readFileSync(`research/experiments/${id}.json`, "utf8"));
    assert.equal(e.protocol_sha256, hash, id);
    assert.equal(e.registered_before_any_real_run, true);
    assert.equal(e.status, "REGISTERED");
    assert.deepEqual(e.results, []);
    assert.match(e.promotion, /^none/);
  }
});

test("one listing is one unit a morning; only a sealed sheet counts; a late reading stands apart", () => {
  const sheets = [
    sheet("2026-12-01", [pick("111111", "rank", { at7: 250, day: "2026-12-08", lens: { momentum: 1 } }), pick("111111", "council", { at7: 250, day: "2026-12-08", lens: { momentum: 1, open: 0 } }), pick("222222", "radar", { at7: 300, day: "2026-12-09", lens: { momentum: 0 } }), pick("333333", "chance", {}), { side: "doors", id: null, name: "x", early: true, at: {}, w: {} }]),
    sheet("2026-12-02", [pick("444444", "rank", { at7: 500, day: "2026-12-09" })], { trial: true }),
    { d: "2026-12-03", picks: [pick("555555", "rank", { at7: 500, day: "2026-12-10" })] }, // no fingerprint: a practice sheet
    sheet("2026-12-10", [pick("666666", "rank", {})]),
  ];
  const units = unitsOf(sheets, { today: "2026-12-14" });
  assert.deepEqual(units.map((u) => [u.d, u.id, u.state, u.hit ?? null]), [["2026-12-01", "111111", "ON_TIME", true], ["2026-12-01", "222222", "LATE", true], ["2026-12-01", "333333", "NO_READING", null], ["2026-12-10", "666666", "NOT_DUE", null]]);
  assert.deepEqual(units[0].votes, { momentum: 1, open: 0 });
  const v = sourceValue(sheets, { today: "2026-12-14" });
  assert.deepEqual([v.units, v.onTime, v.late, v.notDue, v.noReading], [4, 1, 1, 1, 1]);
  assert.deepEqual([v.all.n, v.all.hits], [1, 1], "the late hit is not in the on-time numbers");
});

test("a source's value: with against without, a missing vote unread, a small sample insufficient, a clear one said as this sample's", () => {
  const picks = [];
  for (let i = 0; i < 30; i += 1) picks.push(pick(String(100000 + i), "council", { at7: i < 24 ? 220 : 110, day: "2026-12-08", lens: { momentum: 1, creators: i < 3 ? 1 : 0 } }));
  for (let i = 0; i < 30; i += 1) picks.push(pick(String(200000 + i), "council", { at7: i < 3 ? 220 : 110, day: "2026-12-08", lens: { momentum: 0 } }));
  const v = sourceValue([sheet("2026-12-01", picks)], { today: "2026-12-14" });
  const m = v.sources["lens:momentum"];
  assert.deepEqual([m.with.n, m.with.hits, m.without.n, m.without.hits, m.verdict], [30, 24, 30, 3, "HELPS_IN_THIS_SAMPLE"]);
  assert.ok(m.with.ci[0] > m.without.ci[1]);
  const c = v.sources["lens:creators"];
  assert.deepEqual([c.with.n, c.without.n, c.unread, c.verdict], [3, 27, 30, "INSUFFICIENT_EVIDENCE"], "the 30 units with no creators vote are unread, never 0");
  assert.deepEqual(wilson(0, 0), null);
  // No verdict word promises anything.
  assert.doesNotMatch(JSON.stringify(v), /PROVEN_BEST|GUARANTEE|WINS/);
});

test("the outside clock: an early pick's arrival is a band of days; quiet, open and unread stand apart; a late pick is not a unit", () => {
  const w = (h, d, searched) => ({ [h]: { d, searched } });
  const sheets = [sheet("2026-11-01", [
    pick("1", "radar", { early: true, w: { ...w(7, "2026-11-08", 1), ...w(14, "2026-11-15", 4) } }), // reached by 14
    pick("2", "radar", { early: true, w: { ...w(7, "2026-11-08", 0), ...w(14, "2026-11-15", 1), ...w(28, "2026-11-29", 2) } }), // quiet at 28
    pick("3", "radar", { early: true, w: {} }), // unread at 7
    pick("4", "rank", { early: true, w: w(7, "2026-11-08", 5) }), // reached by 7
    pick("5", "rank", { early: false, w: w(7, "2026-11-08", 9) }), // not early: not a unit
    pick("6", "chance", { early: true, w: w(7, "2026-11-07", 9) }), // read before its day: not a reading
  ]), sheet("2026-12-12", [pick("7", "radar", { early: true })])];
  const b = externalLead(sheets, { today: "2026-12-14", worldHorizons: [...RACE.worldHorizons], worldLine: RACE.worldLine, slack: RACE.slack });
  assert.deepEqual(b.sides.radar, { early: 4, reachedBy: { 7: 0, 14: 1, 28: 0 }, quietAtLast: 1, open: 1, unread: 1 });
  assert.deepEqual(b.sides.rank, { early: 1, reachedBy: { 7: 1, 14: 0, 28: 0 }, quietAtLast: 0, open: 0, unread: 0 });
  assert.equal(b.sides.chance.unread, 1);
  assert.deepEqual(b.bands[14], { afterDay: 7, byDay: 14 });
});

test("the lines hold counts only, and an empty record says NOT_PROVEN", () => {
  const sheets = [sheet("2026-12-10", [pick("987654321", "radar", { early: true, door: "maker", lens: { momentum: 1 } })])];
  const lines = sourceLines(sourceValue(sheets, { today: "2026-12-14" }), externalLead(sheets, { today: "2026-12-14" }));
  assert.ok(lines.some((l) => l.includes("NOT_PROVEN")));
  assert.doesNotMatch(lines.join("\n"), /987654321/);
  assert.equal(SV.h, 7);
});

test("research only: it imports nothing of the race, and the workflow step cannot fail the memory run", () => {
  const lib = readFileSync("research/lib/sourceValue.js", "utf8");
  assert.doesNotMatch(lib, /^import /m);
  const yml = readFileSync(".github/workflows/product-memory.yml", "utf8");
  assert.match(yml, /- name: Source value and the external benchmark \(research, read only\)\n        continue-on-error: true/);
  const script = readFileSync("scripts/research/source-value.mjs", "utf8");
  assert.doesNotMatch(script, /release", "upload|--clobber"\]\); \/\/ upload|gh release upload/);
});
