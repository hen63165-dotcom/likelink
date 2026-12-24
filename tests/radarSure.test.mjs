// 🎯 "The radar is sure" (src/lib/radar/sureVoice.js; the owner, 23.12): only the sealed 3-day chances at 50% and over,
// an open call never named in public, a miss opened like a hit, and never a claim to beat the simple ranking.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SURE, addSure, cleanSure, gradeSure, sureLookBack, sureOpen, surePublic, sureRecord, sureToday } from "../src/lib/radar/sureVoice.js";

const open = [
  { i: "1000000001", a: "2026-12-20", h: 3, o: 40, c: 72 },
  { i: "1000000002", a: "2026-12-20", h: 3, o: 100, c: 50 },
  { i: "1000000003", a: "2026-12-20", h: 3, o: 40, c: 49 },
  { i: "1000000004", a: "2026-12-20", h: 7, o: 40, c: 95 },
  { i: "1000000005", a: "2026-12-23", h: 3, o: 40, c: 80 },
  { i: "1000000006", a: "2026-12-20", h: 3, o: 9, c: 90 },
];
const items = { 1000000001: [["2026-12-23", 44]], 1000000002: [["2026-12-24", 105]] };

test("only 3 days, 50% and over, from 10 orders", () => {
  assert.deepEqual(sureOpen(open).map((c) => c.id), ["1000000001", "1000000002", "1000000005"]);
  assert.equal(SURE.h, 3);
  assert.equal(SURE.from, 50);
});

test("graded by the radar's own rule, never twice, an unread one never a miss", () => {
  let b = addSure({}, open);
  assert.equal(addSure(b, open).calls.length, 3);
  b = gradeSure(b, items, "2026-12-24");
  assert.deepEqual(b.calls.map((c) => c.grade), ["HIT", "MISS", undefined]);
  b = gradeSure(b, { 1000000001: [["2026-12-23", 1]] }, "2027-01-05");
  assert.deepEqual(b.calls.map((c) => c.grade), ["HIT", "MISS", "UNREAD"]);
});

test("the public file: an open call is a count and a day, never an item; a miss opens like a hit", () => {
  const doc = surePublic(gradeSure(addSure({}, open), items, "2026-12-24"), "2026-12-24", { nameOf: (id) => (id === "1000000001" ? "butter squishy" : null) });
  assert.ok(!JSON.stringify(doc).includes("1000000005"));
  assert.deepEqual(doc.open, [{ d: "2026-12-23", due: "2026-12-26", n: 1 }]);
  assert.deepEqual(doc.opened.map((x) => x.grade), ["HIT", "MISS"]);
  const c = cleanSure(JSON.parse(JSON.stringify(doc)));
  assert.equal(c.opened[0].name, "butter squishy");
  assert.equal(cleanSure({ kind: "x" }), null);
  // The look back reaches the page with its dates (24.12: the first screenshot printed an empty range).
  const look = { hits: 18, of: 32, rankHits: 18, mornings: 27, from: "2026-11-23", to: "2026-12-19" };
  assert.deepEqual(cleanSure({ ...doc, look }).look, look);
});

test("the record comes from the board's sealed bins; a member's book is read, a teaser has none", () => {
  const board = { promise: { chance: [{ h: 3, bins: [{ from: 0, n: 100, happened: 2 }, { from: 50, n: 1, happened: 100 }, { from: 60, n: 6, happened: 83.3 }] }, { h: 7, bins: [{ from: 90, n: 11, happened: 18.2 }] }], seal: { text: "1000000001|2026-12-23|3|40|40-50|39-60|72%\n1000000001|2026-12-23|7|40|40-50|39-60|90%\n1000000002|2026-12-23|3|40|-|-|-" } } };
  assert.deepEqual(sureRecord(board), { n: 7, hits: 6, rate: 85.7 });
  assert.deepEqual(sureToday(board).map((x) => [x.item, x.said, x.due]), [["1000000001", 72, "2026-12-26"]]);
  assert.deepEqual(sureToday({ promise: { seal: { sha256: "x" } } }), []);
  assert.equal(sureRecord({}), null);
});

test("the look back gives the simple ranking the same number of picks on the same mornings", () => {
  const doc = { columns: ["horizon", "day", "item", "pacePerDay", "modelChancePct", "grew"], cases: [[3, "d1", "a", 0.1, 60, 0], [3, "d1", "b", 0.2, 10, 1], [3, "d2", "a", 0.1, 10, 1], [7, "d1", "a", 0.1, 99, 1]] };
  assert.deepEqual(sureLookBack(doc), { hits: 0, of: 1, rankHits: 1, mornings: 2, from: "d1", to: "d2" });
});

test("the page says the tie and never a win over the ranking; no negative words in its Hebrew", () => {
  const src = readFileSync("src/components/discover/radar.jsx", "utf8");
  const panel = src.slice(src.indexOf("function RadarSure("), src.indexOf("function ThirtyDays("));
  assert.match(panel, /doc\.look\.rankHits/);
  assert.doesNotMatch(panel, /מנצח|beats|מובטח|guarantee/i);
  assert.doesNotMatch(panel, /(^|[\s"'`(])(לא|אין|ללא)(?=[\s.,:"'`)])/);
  const wf = readFileSync(".github/workflows/radar-v3.yml", "utf8");
  assert.match(wf, /SURE_WRITE: \$\{\{ github\.ref == 'refs\/heads\/main'/);
});
