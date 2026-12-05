// 🛡️ "What you can rely on today" (src/lib/radar/proven.js, the box at the top of /radar; the owner, 5.12:
// "everything reliable and without lies, someone to really lean on, one tool, the radar"). A statement is shown
// as reliable only when its own sealed, graded record passes a bar written before anyone reads the box; everything
// else that makes a call stays "in test" with its numbers as they are, a loss included. These tests pin the bars,
// the statements on 5.12's real board, the wording rules and that the frozen radar is only read.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PROVEN_BAR, fisherGreater, highCalls, provenFacts } from "../src/lib/radar/proven.js";
import { sanitizeBoard } from "../src/lib/growth/radarBoard.js";

// The records of the public board of 5.12.2026 (radar release, board-public.json), as the page reads them.
const BOARD = {
  v: 1,
  at: "2026-12-05T06:00:00Z",
  record: { calls: 4, graded: 1, hits: 0, accuracy: 0, pending: 3, nextDue: "2026-12-08", recent: [] },
  versus: {
    since: "2026-11-26", sheets: 10, today: "2026-12-05",
    protocol: { report: "2026-12-29" },
    horizons: [
      { h: 3, days: 4, pick: { hits: 20, of: 79, rate: 25.3 }, rank: { hits: 22, of: 80, rate: 27.5 }, random: { hits: 2, of: 80, rate: 2.5 }, pickDuel: { wins: 0, losses: 2, ties: 2, p: 0.5 } },
      { h: 7, days: 0, pick: { hits: 0, of: 0, rate: null }, rank: { hits: 0, of: 0, rate: null }, random: { hits: 0, of: 0, rate: null } },
    ],
  },
  promise: {
    coverage: [
      { h: 3, level: 80, n: 1724, held: 1432, rate: 83.1 }, { h: 3, level: 90, n: 1724, held: 1558, rate: 90.4 },
      { h: 7, level: 80, n: 1178, held: 896, rate: 76.1 }, { h: 7, level: 90, n: 1178, held: 1003, rate: 85.1 },
    ],
    chance: [
      { h: 3, line: 10, n: 1381, hits: 74, brier: 0.037, baseRate: 5.4, skill: 27.2, bins: [
        { from: 0, to: 10, n: 1342, said: 2.5, happened: 3.4 }, { from: 40, to: 50, n: 2, said: 44.5, happened: 50 },
        { from: 60, to: 70, n: 6, said: 64.7, happened: 83.3 }, { from: 70, to: 80, n: 5, said: 78, happened: 100 },
        { from: 80, to: 90, n: 4, said: 84.8, happened: 100 }, { from: 90, to: 100, n: 5, said: 95.2, happened: 100 }] },
      { h: 7, line: 25, n: 829, hits: 16, brier: 0.043, baseRate: 1.9, skill: null, bins: [] },
    ],
  },
  baseline: { versus: { radar: { calls: 6, graded: 3, hits: 1 }, naive: { calls: 48, graded: 5, hits: 2 }, random: { calls: 48, graded: 6, hits: 0 }, minGraded: 3 } },
  takeoff: { graded: 1, radar: { hits: 0, of: 1 }, rank: { hits: 2, of: 5 }, random: { hits: 0, of: 5 } },
};

test("the bars are written before the box is read, and the exact test is right", () => {
  assert.deepEqual({ ...PROVEN_BAR }, { minGraded: 50, p: 0.01, highSaid: 50, highMin: 20 });
  assert.ok(Math.abs(fisherGreater(1, 10, 1, 10) - (1 - 45 / 190)) < 1e-9);
  assert.ok(fisherGreater(22, 80, 2, 80) < 1e-5);
  assert.equal(fisherGreater(5, 3, 1, 10), null, "impossible counts read as nothing");
  assert.deepEqual(highCalls(BOARD.promise.chance[0]), { n: 20, hits: 19 }, "said 50% or more: 19 of 20 happened");
});

test("5.12's real board: three statements proven, every other call in test with its numbers, a loss included", () => {
  const { proven, testing } = provenFacts(BOARD);
  assert.deepEqual(proven.map((x) => x.id), ["momentum-3", "range-3", "chance-3"]);
  const text = (id, list = proven) => list.find((x) => x.id === id);
  assert.match(text("momentum-3").he, /27\.5%.*2\.5%/);
  assert.match(text("momentum-3").he, /הדירוג הפשוט, קו הייחוס של המבחן העיוור/, "it names whose rule it is");
  assert.match(text("range-3").he, /90\.4% מ־1,724/);
  assert.match(text("chance-3").en, /27\.2% more accurate.*19 of 20/);
  assert.deepEqual(testing.map((x) => x.id), ["range-7", "chance-7", "blind-test", "early", "new-products", "takeoff"]);
  assert.match(text("blind-test", testing).he, /הדירוג הפשוט מוביל כרגע/, "the ranking's lead is printed");
  assert.match(text("blind-test", testing).he, /29\.12/);
  assert.match(text("blind-test", testing).en, /Dec 29/, "English dates as the page writes them");
  assert.match(text("chance-7", testing).he, /פחות מדויק מהשיעור הבסיסי/, "a chance below the base rate is said as it is");
  assert.match(text("early", testing).he, /פגיעות 0/);
});

test("below a bar nothing is proven: few picks, a weak test, a chance under the base rate, few confident cases", () => {
  const few = structuredClone(BOARD);
  few.versus.horizons[0].rank.of = 40;
  assert.ok(!provenFacts(few).proven.some((x) => x.id === "momentum-3"));
  const close = structuredClone(BOARD);
  Object.assign(close.versus.horizons[0], { rank: { hits: 12, of: 80, rate: 15 }, random: { hits: 6, of: 80, rate: 7.5 } });
  assert.ok(!provenFacts(close).proven.some((x) => x.id === "momentum-3"), "p above 0.01");
  const weak = structuredClone(BOARD);
  weak.promise.chance[0].skill = 0;
  assert.ok(!provenFacts(weak).proven.some((x) => x.id === "chance-3"));
  const thin = structuredClone(BOARD);
  thin.promise.chance[0].bins = thin.promise.chance[0].bins.slice(0, 3);
  assert.doesNotMatch(provenFacts(thin).proven.find((x) => x.id === "chance-3").he, /מתוך/, "under 20 confident cases, no count line");
  const won = structuredClone(BOARD);
  Object.assign(won.versus.horizons[0], { pick: { hits: 40, of: 80, rate: 50 }, pickDuel: { wins: 4, losses: 0, ties: 0, p: 0.125 } });
  const f = provenFacts(won);
  assert.ok(f.testing.some((x) => x.id === "blind-test" && /מובילה כרגע/.test(x.he)), "a lead in the blind test stays in test until its sealed report");
  assert.ok(!f.proven.some((x) => x.id === "blind-test"));
  assert.deepEqual(provenFacts(null), { proven: [], testing: [] });
});

test("it reads the board the page reads (sanitized), and its words follow the owner's rules", () => {
  const clean = sanitizeBoard({ ...BOARD, concepts: [], versus: { ...BOARD.versus, protocol: undefined }, promise: { ...BOARD.promise, v: 1, at: "2026-12-05", horizons: [] } });
  assert.ok(clean, "the page's own sanitizer keeps the board");
  const { proven, testing } = provenFacts(clean);
  assert.deepEqual(proven.map((x) => x.id), ["momentum-3", "range-3", "chance-3"], "the same statements survive the page's sanitizer");
  const all = [...proven, ...testing];
  for (const x of all) {
    assert.doesNotMatch(x.he, /(^|[\s"(])(לא|אין|ללא)(?=[\s,.)]|$)/, `positive wording: ${x.he}`);
    assert.doesNotMatch(`${x.he} ${x.en}`, /בטוח|מובטח|תחזית|יהיה להיט|guarantee|only one in the world|!/i);
    assert.ok(x.he && x.en);
  }
});

test("the frozen radar is only read: one import of its own proof rule, nothing written, no network", () => {
  const src = readFileSync(new URL("../src/lib/radar/proven.js", import.meta.url), "utf8");
  assert.deepEqual(src.match(/^import .*$/gm), ['import { provenOf } from "../growth/radarPromise.js";']);
  assert.doesNotMatch(src, /fetch\(|writeFile|localStorage|process\.env/);
  const page = readFileSync(new URL("../src/components/discover/radar.jsx", import.meta.url), "utf8");
  assert.match(page, /<RelyToday board=\{board\} \/>/);
  assert.match(page, /על מה אפשר לסמוך היום/);
});
