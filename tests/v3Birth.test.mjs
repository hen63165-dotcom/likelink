// 👶 The birth certificate (radar-v3/lib/birth.js; the owner, 7.12): a thing is born when unrelated doors name it in
// the same week, at a computed rarity — never one door repeating itself, never an old name, never a guess.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { BIRTH, birthsOf, recordBirths, birthText, doorWeights, wordsOf } from "../radar-v3/lib/birth.js";

const T = "2026-12-07";
const noise = (door, country, n) => Array.from({ length: n }, (_, i) => ({ name: `thing ${door} ${country} ${i} widget${i}`, door, country, first: T }));

test("words: the thing's content words, plural folded, stop words and digits out", () => {
  assert.deepEqual(wordsOf("Who Cares watches 2026"), ["care", "watch", "who"]);
  assert.deepEqual(wordsOf("שעון who cares"), ["care", "who", "שעון"]);
  assert.deepEqual(wordsOf("glass boxes dress"), ["box", "dres", "glass"].map((w) => (w === "dres" ? "dress" : w)).sort());
});

test("two unrelated doors naming the same new thing: born, with its computed rarity", () => {
  const sig = [
    { name: "who cares watch", door: "spark", country: "il", first: "2026-12-05" },
    { name: "Who Cares Watch", door: "maker", country: "us", first: "2026-12-06" },
    ...noise("spark", "il", 10), ...noise("maker", "us", 5),
  ];
  const { births, tally } = birthsOf(sig, T);
  assert.equal(births.length, 1);
  assert.equal(births[0].key, "care watch who");
  assert.equal(births[0].first, "2026-12-05");
  assert.deepEqual(births[0].doors, ["maker:us", "spark:il"]);
  // V·(11/V)·(6/V) = 66/50000 ≈ 0.00132 → surprise ≈ 2.88: computed, never assumed.
  const E = BIRTH.vocabulary * (11 / BIRTH.vocabulary) * (6 / BIRTH.vocabulary);
  assert.equal(births[0].surprise, Math.round(-Math.log10(E) * 100) / 100);
  assert.ok(births[0].surprise >= BIRTH.minSurprise);
  assert.equal(tally.births, 1);
});

test("one door alone is never a birth, however often it repeats", () => {
  const sig = [1, 2, 3].map((i) => ({ name: "who cares watch", door: "spark", country: "il", first: T }));
  assert.equal(birthsOf(sig, T).births.length, 0);
});

test("the same door kind in two countries counts as two doors; an old name is growth, never a birth", () => {
  const two = [{ name: "jelly bag", door: "spark", country: "il", first: T }, { name: "jelly bags", door: "spark", country: "us", first: T }];
  assert.equal(birthsOf(two, T).births.length, 1);
  const old = two.map((s) => ({ ...s, first: "2026-11-01" }));
  assert.equal(birthsOf(old, T).births.length, 0);
});

test("a crowded week lowers the rarity below the bar: no birth by coincidence", () => {
  const sig = [{ name: "lamp", door: "spark", country: "il", first: T }, { name: "lamp", door: "maker", country: "us", first: T }, ...noise("spark", "il", 20000), ...noise("maker", "us", 20000)];
  assert.equal(birthsOf(sig, T).births.filter((b) => b.key === "lamp").length, 0);
});

test("the book keeps the first birth day, adds doors later, forgets after its days", () => {
  const b1 = { key: "care watch who", name: "who cares watch", doors: ["spark:il", "maker:us"], first: "2026-12-05", surprise: 3 };
  let book = recordBirths({}, [b1], T);
  book = recordBirths(book, [{ ...b1, doors: ["story:jp"], surprise: 4 }], "2026-12-09");
  assert.equal(book["care watch who"].born, T);
  assert.deepEqual(book["care watch who"].doors, ["maker:us", "spark:il", "story:jp"]);
  assert.equal(book["care watch who"].surprise, 4);
  assert.deepEqual(recordBirths(book, [], "2027-04-01"), {});
  assert.equal(birthText([b1], T), `${T}|care watch who|2026-12-05|2`);
});

test("a door's weight comes only from graded births, 1 until then", () => {
  assert.deepEqual(doorWeights({ a: { doors: ["spark:il"], grade: null } }), {});
  const w = doorWeights({ a: { doors: ["spark:il", "maker:us"], grade: "HIT" }, b: { doors: ["spark:us"], grade: "MISS" }, c: { doors: ["maker:jp"], grade: "HIT" } });
  assert.ok(w.maker > w.spark);
});

test("the run prints counts and a SHA-256 only, never a name", () => {
  const src = readFileSync("scripts/radar-v3/run.mjs", "utf8");
  const line = src.split("\n").find((l) => l.includes("births (the birth certificate"));
  assert.ok(line && !/\.name\b|\.key\b|births\.map/.test(line));
});
