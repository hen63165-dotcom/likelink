// 🎓 The birth certificate's grade (radar-v3/lib/birth.js; the owner, 8.12: "why not from now — like a birth"):
// written before the first grade. Births and a one-door control are read from the 13 countries' search box on their
// birth day and at 7, 14 and 28 days; a thing the world already searched on its birth day is never counted; the rule
// is read only with 20 graded a side, a larger share and a one-sided Fisher p ≤ 0.05.
import test from "node:test";
import assert from "node:assert/strict";
import { BIRTH, birthsOf, controlsOf, recordBirths, recordControls, birthDue, recordBirthWorld, birthGrade, birthTables, birthLines, doorWeights } from "../radar-v3/lib/birth.js";

const add = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const D = "2026-12-08";

test("the rule is written before the first grade", () => {
  assert.deepEqual([...BIRTH.horizons], [7, 14, 28]);
  assert.equal(BIRTH.worldLine, 3);
  assert.equal(BIRTH.minGraded, 20);
  assert.equal(BIRTH.p, 0.05);
});

test("a control is drawn from things only one door named today, never a birth, as many as the births", () => {
  const signals = [
    { name: "jelly bag charm", door: "spark", country: "US", first: D },
    { name: "jelly bag charm", door: "maker", country: null, first: D },
    { name: "felt cat lamp", door: "spark", country: "KR", first: D },
    { name: "moss mirror", door: "story", country: "JP", first: D },
  ];
  const r = birthsOf(signals, D, { rules: { ...BIRTH, vocabulary: 1e9 } });
  assert.equal(r.births.length, 1);
  assert.ok(r.singles.length >= 2);
  const c = controlsOf(r.singles, r.births, D);
  assert.equal(c.length, 1);
  assert.ok(!r.births.some((b) => b.key === c[0].key));
  assert.deepEqual(controlsOf(r.singles, r.births, D), c, "the day's hash order: the same every time");
});

test("read on the birth day and at each horizon; known on the birth day is never counted", () => {
  let book = recordBirths({}, [{ key: "a", name: "a", doors: ["spark:US", "maker"], first: D, surprise: 3 }, { key: "k", name: "k", doors: ["spark:US", "story:JP"], first: D, surprise: 3 }], D);
  book = recordControls(book, [{ key: "c", name: "c", doors: ["spark:KR"], first: D }], D);
  assert.equal(book.c.role, "control");
  assert.deepEqual(birthDue(book, D).map((x) => x.key).sort(), ["a", "c", "k"]);
  book = recordBirthWorld(book, { a: { searched: 0 }, c: { searched: 1 }, k: { searched: 5 } }, D);
  assert.equal(birthGrade(book.k, 7, add(D, 7)), "NOT_EARLY");
  assert.equal(birthGrade(book.a, 7, add(D, 6)), "OPEN");
  const d7 = add(D, 7);
  assert.deepEqual(birthDue(book, d7).map((x) => x.key).sort(), ["a", "c"]);
  book = recordBirthWorld(book, { a: { searched: 4 }, c: { searched: 0 } }, d7);
  assert.equal(birthGrade(book.a, 7, d7), "REACHED");
  assert.equal(birthGrade(book.c, 7, d7), "QUIET");
  assert.equal(birthGrade(book.a, 14, add(D, 18)), "UNREAD", "a reading 3 days past its day is left out, never quiet");
  const t = birthTables(book, d7);
  assert.deepEqual([t[7].birth.reached, t[7].birth.graded, t[7].birth.notEarly, t[7].control.graded], [1, 1, 1, 1]);
  assert.equal(t[7].works, false, "never read below 20 graded a side");
  assert.match(birthLines(t)[0], /measuring/);
});

test("the 14-day grade feeds the door weights; a control never does", () => {
  let book = recordBirths({}, [{ key: "a", name: "a", doors: ["spark:US", "maker"], first: D, surprise: 3 }], D);
  book = recordControls(book, [{ key: "c", name: "c", doors: ["spark:KR"], first: D }], D);
  book = recordBirthWorld(book, { a: { searched: 0 }, c: { searched: 0 } }, D);
  book = recordBirthWorld(book, { a: { searched: 6 }, c: { searched: 6 } }, add(D, 14));
  assert.equal(book.a.grade, "HIT");
  assert.equal(book.c.grade, null);
  assert.ok(doorWeights(book).spark > 0);
});

test("the rule works only with enough graded, a larger share and p ≤ 0.05", () => {
  const book = {};
  for (let i = 0; i < 25; i++) book[`b${i}`] = { born: D, role: undefined, w0: { searched: 0 }, w: { 7: { searched: i < 15 ? 5 : 0 } } };
  for (let i = 0; i < 25; i++) book[`c${i}`] = { born: D, role: "control", w0: { searched: 0 }, w: { 7: { searched: i < 2 ? 5 : 0 } } };
  const t = birthTables(book, add(D, 8));
  assert.equal(t[7].works, true);
  assert.ok(t[7].p < 0.05);
});
