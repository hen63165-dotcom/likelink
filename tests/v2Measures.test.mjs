// 📏 One count for every door (the owner, 15.12). Two faults of 15.12, pinned here so they cannot return:
// the feed's graded post said "רדאר V2: 7 מתוך 16" for 12.12 at 3 days while the proof page said growth 5 of 8
// (V2's growth and trap claims were added together), and the manifest counted 1,000 of the 1,700 closed outcomes
// (the database answers at most 1,000 rows a request). The fixtures are the real counts read from the database
// on 15.12; nothing here changes a forecast or a grade.
import test from "node:test";
import assert from "node:assert/strict";
import { allRows, measuresOf, pointsBetween, sheetOf, MEASUREMENT_VERSION } from "../measures/v2.js";
import { gradeFacts, correctedPost, render } from "../radar-v2/edge/feed.js";
import { gradeOf } from "../radar-v2/edge/geo.js";

const rowsOf = (d, h, counts) => counts.flatMap(([contender, kind, result, n]) => Array.from({ length: n }, () => ({ result, v2_predictions: { d, h, kind, contender } })));

// 12.12, 3 days: the database's own counts (15.12).
const D1212 = rowsOf("2026-12-12", 3, [
  ["canary", "g", "HIT", 4], ["random", "g", "MISS", 8], ["rank", "g", "HIT", 9], ["rank", "g", "MISS", 3],
  ["twin", "g", "HIT", 2], ["twin", "g", "MISS", 4], ["v2", "g", "HIT", 5], ["v2", "g", "MISS", 3],
  ["v2", "t", "HIT", 2], ["v2", "t", "MISS", 6],
]);

// The feed's count before 15.12, kept here only to show the contradiction it made.
function oldMixedCount(rows) {
  const by = {};
  for (const r of rows) {
    const p = r.v2_predictions;
    if (r.result === "UNREAD") continue;
    const c = (by[p.contender] ||= { hits: 0, graded: 0 });
    c.graded += 1;
    if (r.result === "HIT") c.hits += 1;
  }
  return by;
}

test("the 12.12 contradiction: the old feed count said 7 of 16 where the proof page says growth 5 of 8", () => {
  const old = oldMixedCount(D1212);
  const page = gradeOf(D1212, "2026-12-12", 3);
  assert.deepEqual([old.v2.hits, old.v2.graded], [7, 16]);
  assert.deepEqual([page.by.v2.hits, page.by.v2.graded], [5, 8]);
  assert.notEqual(old.v2.graded, page.by.v2.graded, "the old count disagrees with the proof page");
});

test("after the fix the feed, the proof page and the shared count agree on 12.12 at 3 days", () => {
  const sheet = sheetOf(D1212, { d: "2026-12-12", h: 3 });
  const page = gradeOf(D1212, "2026-12-12", 3);
  assert.deepEqual([sheet.growth.v2.hits, sheet.growth.v2.closed], [page.by.v2.hits, page.by.v2.graded]);
  assert.deepEqual([sheet.growth.rank.hits, sheet.growth.rank.closed], [9, 12]);
  assert.deepEqual([sheet.trap.hits, sheet.trap.closed], [page.trap.held, page.trap.graded]);
  const [f] = gradeFacts(D1212);
  assert.equal(f.id, "grade-20261212-h3");
  const text = render(f, 0).text_he;
  assert.match(text, /צמיחה · רדאר V2: 5 מתוך 8/);
  assert.match(text, /צמיחה · הדירוג הפשוט: 9 מתוך 12/);
  assert.match(text, /מלכודות של רדאר V2 \(נשארו מתחת לקו\): 2 מתוך 8/);
  assert.doesNotMatch(text, /7 מתוך 16/);
  assert.equal(f.graded, 8 + 12 + 8 + 6 + 8, "growth of every contender plus the traps");
});

test("a stored graded post is shown corrected, its variant and link kept", () => {
  const stored = { id: "grade-20261212-h3", event_kind: "graded", variant: 1, text_he: "רדאר V2: 7 מתוך 16", link: "x" };
  const shown = correctedPost(stored, D1212);
  assert.match(shown.text_he, /5 מתוך 8/);
  assert.doesNotMatch(shown.text_he, /7 מתוך 16/);
  assert.equal(shown.variant, 1);
  const seal = { id: "seal-20261212", event_kind: "sealed_day", text_he: "t" };
  assert.equal(correctedPost(seal, D1212), seal);
});

// The whole database on 15.12 (kind, contender, result, count).
const ALL = rowsOf("2026-12-01", 3, [
  ["v2", "a", "HIT", 3], ["v2", "a", "MISS", 75], ["canary", "g", "HIT", 80], ["canary", "g", "MISS", 75],
  ["random", "g", "HIT", 15], ["random", "g", "MISS", 304], ["rank", "g", "HIT", 231], ["rank", "g", "MISS", 79],
  ["twin", "g", "HIT", 28], ["twin", "g", "MISS", 283], ["v2", "g", "HIT", 122], ["v2", "g", "MISS", 227],
  ["v2", "t", "HIT", 39], ["v2", "t", "MISS", 139],
].map(([c, k, r, n]) => [c, k, r, n]));

test("every page is read: a server that answers 1,000 rows a request no longer cuts the record", async () => {
  assert.equal(ALL.length, 1700);
  const capped = async (path) => {
    const q = new URLSearchParams(path.split("?")[1]);
    const limit = Math.min(1000, Number(q.get("limit") || 1000));
    const offset = Number(q.get("offset") || 0);
    return ALL.slice(offset, offset + limit);
  };
  const one = await capped("v2_outcomes?limit=20000");
  assert.equal(one.length, 1000, "one request (the manifest before 15.12) saw 1,000 of 1,700");
  const all = await allRows(capped, "v2_outcomes?order=prediction_id.asc");
  assert.equal(all.length, 1700);
});

test("the explicit counters: growth 122/349 against the ranking 231/310 is -39.6 points from the raw fractions", () => {
  const m = measuresOf(ALL, { asOf: "2026-12-15T00:00:00Z" });
  assert.equal(m.measurement_version, MEASUREMENT_VERSION);
  assert.deepEqual([m.growth_hits, m.growth_closed, m.ranking_hits, m.ranking_closed], [122, 349, 231, 310]);
  assert.deepEqual([m.trap_hits, m.trap_closed, m.arrival_hits, m.arrival_closed], [39, 178, 3, 78]);
  assert.equal(m.growth_vs_ranking_points, -39.6);
  assert.equal(pointsBetween({ hits: 122, closed: 349 }, { hits: 231, closed: 310 }), -39.6);
  assert.equal(m.growth_vs_chance_points, Math.round((122 / 349 - 15 / 319) * 1000) / 10);
});

test("the frozen manifest's older fields agree with the explicit counters once every page is read", async () => {
  const { manifestOf } = await import("../radar-v2/edge/manifest.js");
  const closed = ALL.filter((r) => r.result === "HIT" || r.result === "MISS");
  const body = manifestOf({ closed, now: Date.parse("2026-12-15T00:00:00Z") });
  const m = measuresOf(ALL);
  assert.equal(body.trap_closed, m.trap_closed);
  assert.equal(body.verified_alpha_spread_vs_ranking, m.growth_vs_ranking_points);
  assert.equal(body.sample_size_closed, m.growth_closed + m.trap_closed + m.arrival_closed, "sample_size_closed = every closed V2 claim, as its definition says");
  // Before 15.12 the manifest saw only the first 1,000 rows: a cut of the record, never the whole.
  const cut = manifestOf({ closed: closed.slice(0, 1000), now: Date.parse("2026-12-15T00:00:00Z") });
  assert.notEqual(cut.sample_size_closed, body.sample_size_closed);
});
