// 📒 The cohort book (radar-v3/lib/cohort.js): every unsold name inside the band, written every morning
// with what the doors outside the marketplace said of it, graded later by the stores that came to sell
// it. These tests pin that a morning's sheet never reads a day after it, that a window is graded only
// once the radar read its due day, that a name the radar no longer holds is unread (never a zero), and
// that the tables count what they say.
import test from "node:test";
import assert from "node:assert/strict";
import { COHORT, OUT, cohortLines, cohortReplay, cohortSheet, cohortStep, cohortTables, gradeSheet, storesByKey, twoShares, unsoldDay } from "../radar-v3/lib/cohort.js";

const D0 = "2026-12-01";
const day = (n) => new Date(Date.parse(`${D0}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const shops = (n, d, from = 0) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`s${from + i}`, d]));

/** Three names: a spice rack creators show (4 stores), a cloud lamp nobody outside names (5), a jelly charm with new shop domains (3). */
function state({ later = {} } = {}) {
  const ps = {
    "spice rack": { ...shops(2, day(-10)), ...shops(2, day(-2), 2), ...(later.rack || {}) },
    "spice racks": { s0: day(-12) }, // the same name in its plural: the earliest day wins
    "cloud lamp": { ...shops(5, day(-3), 10) },
    "jelly charm": { ...shops(3, day(-1), 20), ...(later.charm || {}) },
    "lone thing": { x: day(-1) }, // one store: outside the band
  };
  const days = [day(-12), day(-3), day(-2), day(-1), day(0), ...(later.days || [])];
  return {
    prelaunch: { ps, days },
    hauls: { "spice rack": { [day(-1)]: ["c1", "c2"], [day(-4)]: ["c3"] }, "cloud lamp": { [day(-30)]: ["c1", "c2", "c3"] } },
    shopWords: { w: { "jelly charm": { [day(-2)]: 2 } } },
    noise: {},
  };
}

test("a name's stores, its earliest day per store, across the phrases that share its key", () => {
  const m = storesByKey(state().prelaunch);
  assert.equal(m.get("spice rack").get("s0"), day(-12));
  assert.equal(m.get("spice rack").size, 4);
  assert.equal(unsoldDay(state().prelaunch), day(0));
});

test("the morning's sheet: the band, the week, the window and the doors outside, as of that morning only", () => {
  const s = cohortSheet(state(), day(0));
  const row = (k) => s.rows.find((r) => r[0] === k);
  assert.deepEqual(s.rows.map((r) => r[0]), ["cloud lamp", "jelly charm", "spice rack"], "the one-store name is outside the band");
  // [key, stores, week, window, channels, domains, f]
  assert.deepEqual(row("spice rack"), ["spice rack", 4, 2, 4, 3, 0, OUT.creators]);
  assert.deepEqual(row("jelly charm"), ["jelly charm", 3, 3, 3, 0, 2, OUT.shops]);
  assert.equal(row("cloud lamp")[6], 0, "a haul 30 days old is outside the window");
  // Stores that come after the morning never change it (no look ahead).
  const later = cohortSheet(state({ later: { rack: shops(9, day(3), 40), days: [day(3)] } }), day(0));
  assert.deepEqual(later.rows, s.rows);
  assert.deepEqual([later.rank, later.chance], [s.rank, s.chance]);
  // The simple ranking: the most new stores in the last week first.
  assert.deepEqual(s.rank.map((i) => s.rows[i][0]), ["cloud lamp", "jelly charm", "spice rack"]);
});

test("a window is graded only once the radar read its due day, by the stores that came after the morning", () => {
  const sheet = cohortSheet(state(), day(0));
  const open = gradeSheet(sheet, state().prelaunch);
  assert.deepEqual(open.grades, {}, "the radar has not read day 7 yet");
  const st = state({ later: { rack: shops(4, day(5), 40), charm: shops(1, day(9), 60), days: [day(5), day(7), day(9)] } });
  const g = gradeSheet(sheet, st.prelaunch);
  assert.ok(g.grades[7] && !g.grades[14]);
  const at = (k) => g.grades[7][sheet.rows.findIndex((r) => r[0] === k)];
  assert.equal(at("spice rack"), 4, "four stores came on day 5");
  assert.equal(at("jelly charm"), 0, "its new store came on day 9, after the 7-day window");
  // A name the radar's book no longer holds is unread, never zero.
  const gone = gradeSheet(sheet, { ...st.prelaunch, ps: { "spice rack": st.prelaunch.ps["spice rack"] } });
  assert.equal(gone.grades[7][sheet.rows.findIndex((r) => r[0] === "cloud lamp")], null);
});

test("the morning's step writes once, on a morning the radar read, and keeps what it graded", () => {
  const a = cohortStep({}, state(), day(0));
  assert.equal(a.wrote.rows.length, 3);
  const again = cohortStep(a.book, state(), day(0));
  assert.equal(again.wrote, null);
  assert.equal(again.book.sheets.length, 1);
  // A morning the radar did not read its unsold listings writes nothing.
  assert.equal(cohortStep(a.book, state(), day(1)).wrote, null);
  // Sheets older than the keep leave.
  assert.equal(cohortStep(a.book, state(), day(COHORT.keepDays)).book.sheets.length, 0);
});

test("the tables count what they say, and a share needs twenty a side for a p-value", () => {
  const sheet = cohortSheet(state(), day(0));
  const st = state({ later: { rack: shops(4, day(5), 40), days: [day(7)] } });
  const t = cohortTables([gradeSheet(sheet, st.prelaunch)]);
  assert.equal(t[7].all.graded, 3);
  assert.equal(t[7].outside.graded, 2);
  assert.equal(t[7].outside.doubled, 1, "the rack's stores went 4 → 8");
  assert.equal(t[7].none.doubled, 0);
  assert.equal(t[7].creators.doubled, 1);
  assert.equal(t[7].all.line, 0, "8 stores is under the hunter's line of 25");
  assert.equal(t[14].all.graded, 0);
  assert.equal(t[7].compare.outsideVsNone.doubled, null);
  assert.equal(twoShares(30, 100, 10, 100) < 0.01, true);
  assert.equal(twoShares(10, 100, 10, 100), 1);
  // The log names no name.
  const lines = cohortLines(cohortStep({}, state(), day(0)), t);
  assert.ok(lines.every((l) => !/spice|cloud|jelly/.test(l)));
  assert.match(lines[0], /3 unsold names inside the band/);
});

test("the book written backwards: one sheet a past morning the radar read, the first left out, each graded by the days after", () => {
  const st = state({ later: { rack: shops(4, day(5), 40), days: [day(5), day(7)] } });
  const sheets = cohortReplay(st);
  // Mornings read: −12, −3, −2, −1, 0, 5, 7 → the first left out; a morning needs its 7-day due read (≤ day 7).
  assert.deepEqual(sheets.map((s) => s.d), [day(-3), day(-2), day(-1), day(0)]);
  // The morning of day −3 knew only the stores it had seen by then.
  const early = sheets[0];
  assert.deepEqual(early.rows.find((r) => r[0] === "cloud lamp")?.[1], 5);
  assert.equal(early.rows.find((r) => r[0] === "jelly charm"), undefined, "its stores came after day −3");
  assert.ok(sheets.every((s) => s.grades[7]));
});

test("the hunter's own doors mark today's sheet once, apart from the earlier record", async () => {
  const { OUT2, hunterBits, keysOfName, markHunterDoors, cohortTables: tables } = await import("../radar-v3/lib/cohort.js");
  assert.ok(keysOfName("Butter Squishy toy for kids").has("butter squishy"));
  const today = "2026-12-24";
  const bits = hunterBits([{ name: "butter squishy", door: "spark-web", first: today }, { name: "butter squishy pack", door: "maker", first: "2026-12-20" }, { name: "old thing here", door: "story", first: "2026-11-01" }], today);
  assert.equal(bits.get("butter squishy"), OUT2.box | OUT2.maker);
  assert.equal(bits.has("old thing"), false); // outside the window
  const sheet = { d: today, rows: [["butter squishy", 5, 1, 2, 0, 0, 0], ["plain rack", 5, 1, 2, 0, 0, 0]], rank: [1], chance: [0], grades: {} };
  assert.equal(markHunterDoors(sheet, [{ name: "butter squishy", door: "spark-yt", first: today }], today), 1);
  assert.equal(sheet.rows[0][7], OUT2.box);
  assert.equal(sheet.rows[1][7], 0);
  assert.equal(markHunterDoors(sheet, [{ name: "plain rack", door: "maker", first: today }], today), 0); // once
  assert.equal(sheet.rows[1][7], 0);
  const t = tables([{ ...sheet, grades: { 7: [6, 0] } }, { d: "2026-12-10", rows: [["old name", 5, 1, 2, 0, 0, 2]], rank: [0], chance: [0], grades: { 7: [9] } }]);
  assert.equal(t[7].hunter.graded, 1); // only the marked sheet
  assert.equal(t[7].hunter.doubled, 1);
  assert.equal(t[7].rank2.graded, 1);
  assert.equal(t[7].outside.graded, 1); // the earlier record unchanged
});
