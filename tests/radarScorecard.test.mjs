// 📋 The 30-day report (radarScorecard.js): the five questions of the owner's plan, answered from the
// board only, never flattering: MEASURING until the record is large enough; LEADS/BEHIND only from counts.
import test from "node:test";
import assert from "node:assert/strict";
import { scorecard, testDay } from "../src/lib/growth/radarScorecard.js";

test("the test's mornings count from 29.11 to 28.12", () => {
  assert.equal(testDay("2026-11-28"), 0);
  assert.equal(testDay("2026-11-29"), 1);
  assert.equal(testDay("2026-12-28"), 30);
  assert.equal(testDay("2027-01-05"), 30);
});

test("an empty board measures, it never leads", () => {
  const s = scorecard({}, "2026-11-30");
  assert.equal(s.rows.length, 5);
  assert.ok(s.rows.every((r) => r.state === "MEASURING"), JSON.stringify(s.rows.map((r) => r.state)));
});

test("each state says what the counts say, a loss included", () => {
  const board = {
    rivals: { all: { compared: 9, ahead: 0, rivalFirst: 4, quiet: 5 } },
    record: { graded: 12, hits: 5, accuracy: 42, pending: 3 },
    googleRace: { all: { read: 20, ahead: 6, googleFirst: 2, quiet: 12, medianAheadMinDays: 9 } },
    clock: { observed: 1, typicalDays: null },
    versus: { horizons: [
      { h: 3, days: 20, leader: { rate: 31 }, rank: { rate: 25 }, leaderDuel: { wins: 15, losses: 3, ties: 2, p: 0.008 } },
      { h: 7, days: 16, leader: { rate: 18 }, rank: { rate: 19 }, leaderDuel: { wins: 5, losses: 6, ties: 5, p: 1 } },
    ] },
  };
  const s = scorecard(board, "2026-12-20");
  const st = Object.fromEntries(s.rows.map((r) => [r.id, r.state]));
  assert.equal(st.rivals, "BEHIND", "a rival first is said as such");
  assert.equal(st.record, "MEASURED");
  assert.equal(st.lead, "LEADS");
  assert.equal(st.israel, "MEASURING");
  assert.equal(st.duel, "NOT_YET_SIGNIFICANT", "one horizon significant, the other not: never 'leads'");
  assert.equal(s.rows.find((r) => r.id === "duel").value[0].state, "LEADS");
  assert.equal(s.day, 22);
});
