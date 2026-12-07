// The weekly report (src/lib/radar/weeklyReport.js): only what the public records say, a missing record said as missing.
import test from "node:test";
import assert from "node:assert/strict";
import { weeklyReport, daysBetween } from "../src/lib/radar/weeklyReport.js";

test("days to the end of the freeze", () => {
  assert.equal(daysBetween("2026-12-07", "2026-12-29"), 22);
  assert.equal(daysBetween("x", "2026-12-29"), null);
});

test("without a board it says so and invents nothing", () => {
  const md = weeklyReport(null, { today: "2026-12-07" });
  assert.match(md, /הלוח הציבורי של הרדאר לא נקרא השבוע/);
  assert.doesNotMatch(md, /\d+(\.\d+)?%/);
});

test("with a board, every number comes from it", () => {
  const board = {
    at: "2026-12-05T05:50:00Z",
    versus: { horizons: [{ h: 3, rank: { hits: 22, of: 80, rate: 27.5 }, random: { hits: 2, of: 80, rate: 2.5 }, leader: { hits: 6, of: 20, rate: 30 }, leaderDuel: { wins: 0, losses: 0, ties: 1 } }] },
    callGate: { d: "2026-12-05", rising: 1, called: 1, saturated: 3 },
    anchors: { list: [{ d: "2026-12-04", height: 978720 }] },
  };
  const md = weeklyReport(board, { manifest: { unbroken_chain_days: 8, tampered_records_count: 0, sample_size_closed: 40 }, today: "2026-12-07" });
  assert.match(md, /27\.5%/);
  assert.match(md, /978,720/);
  assert.match(md, /רווי 3/);
  assert.match(md, /ימים חתומים ברצף: 8/);
  assert.doesNotMatch(md, /מספר 1|הכי טוב בעולם|מובטח/);
});
