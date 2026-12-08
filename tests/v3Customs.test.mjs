// 🛃 The customs echo (radar-v3/lib/customs.js): a strict match between a kind's head noun and a doubled customs
// line, a look back labelled as one, and a forward sheet sealed before its outcome, graded by the rule written first.
import test from "node:test";
import assert from "node:assert/strict";
import { CUSTOMS, customsBacktest, customsLines, customsSheet, customsVerdict, gradeCustoms, headNoun, kindGrowth, matchKind, sheetText } from "../radar-v3/lib/customs.js";

const US = { partners: [{ id: "CN", top: [{ code: "7013376090", label: "DRINKING GLASSES VAL OV $5 EA NT CUT OR ENGR NESOI", valuePct: 604 }, { code: "9619002100", label: "SANITARY TOWELS/TAMPONS DIAPERS", valuePct: 495 }] }] };
const EU = { partners: [{ id: "CN", top: [{ code: "33030090", label: "Toilet waters (excl. aftershave lotions)", valuePct: 156 }, { code: "1", label: "Slow line", valuePct: 40 }] }] };

test("only doubled lines, from every market", () => {
  const lines = customsLines({ eu: EU, us: US });
  assert.equal(lines.length, 3);
  assert.deepEqual([...new Set(lines.map((l) => l.market))].sort(), ["EU", "US"]);
});

test("the match is the kind's own head noun as a whole word, never a generic word", () => {
  const lines = customsLines({ eu: EU, us: US });
  assert.equal(headNoun("crystal drinking glass"), "glass");
  assert.deepEqual(matchKind("crystal drinking glass", lines).markets, ["US"]);
  assert.equal(matchKind("glasses case", lines), null, "a generic last word names nothing");
  assert.equal(headNoun("phone holder"), null, "a holder is the thing, and it names nothing");
  assert.equal(matchKind("hair claw", lines), null);
  assert.equal(matchKind("waterproof diaper", lines).head, "diaper");
  assert.equal(matchKind("lip set", lines), null);
});

const R = (d, top) => ({ d, top });
const readings = {
  a: [R("2026-11-20", [["1", 100], ["2", 100], ["3", 100]]), R("2026-11-27", [["1", 130], ["2", 120], ["3", 115]])],
  b: [R("2026-11-20", [["4", 100], ["5", 100], ["6", 100]]), R("2026-11-27", [["4", 101], ["5", 100], ["6", 102]])],
};

test("a kind's growth is the median of its shared items over the week", () => {
  assert.equal(Math.round(kindGrowth(readings.a, "2026-11-20", 7) * 100), 20);
  assert.equal(kindGrowth(readings.a, "2026-11-27", 7), null, "no later reading: no growth");
});

test("the look back counts mornings won and lost, matched kinds against the rest", () => {
  const lines = customsLines({ us: US });
  const r = customsBacktest([{ id: "a", en: "drinking glass" }, { id: "b", en: "hair claw" }], readings, lines);
  assert.equal(r.matchedKinds, 1);
  assert.equal(r.mornings, 1);
  assert.equal(r.wins, 1);
  assert.deepEqual(r.echo, { n: 1, hits: 1 });
  assert.deepEqual(r.rest, { n: 1, hits: 0 });
});

test("the forward sheet is fixed by the day, sealed as text, graded only when due, and leads only by the rule", () => {
  const lines = customsLines({ us: US });
  const kinds = [{ id: "a", en: "drinking glass" }, { id: "b", en: "hair claw" }, { id: "c", en: "phone stand" }];
  const s = customsSheet("2026-11-20", kinds, lines);
  assert.deepEqual(s.echo, ["a"]);
  assert.equal(s.control.length, 1);
  assert.deepEqual(customsSheet("2026-11-20", kinds, lines), s, "the same day draws the same control");
  assert.match(sheetText(s), /^customs\|2026-11-20\necho\|a\ncontrol\|/);
  let book = { "2026-11-20": { ...s, control: ["b"] } };
  assert.equal(gradeCustoms(book, readings, "2026-11-26")["2026-11-20"].graded, undefined, "not due before h+1 days");
  book = gradeCustoms(book, readings, "2026-11-28");
  assert.deepEqual(book["2026-11-20"].echoGrade, { n: 1, hits: 1 });
  const v = customsVerdict(book);
  assert.equal(v.wins, 1);
  assert.equal(v.leads, false, "one morning is never significant");
  assert.equal(CUSTOMS.alpha, 0.05);
});
