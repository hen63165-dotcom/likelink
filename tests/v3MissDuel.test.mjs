// ⚔️ The miss duel (radar-v3/lib/missDuel.js): the sealed forward test of the miss lab's finding.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MISS_DUEL, addSheet, duelLines, duelSheet, duelText, duelVerdict, gradeBook, latestDay } from "../radar-v3/lib/missDuel.js";
import { dayNum, dayStr } from "../radar-v3/lib/missLab.js";

const day = (n) => dayStr(dayNum("2026-12-01") + n);
const s = (vals) => vals.map((v, i) => [day(i), v]);
const world = (len) => {
  const items = {};
  for (let i = 0; i < 70; i++) items[`j${String(i).padStart(2, "0")}`] = s([20, 20, 20, 20, 20, 60, ...Array(len - 6).fill(60)]);
  for (let i = 0; i < 70; i++) items[`r${String(i).padStart(2, "0")}`] = s(Array.from({ length: len }, (_, d) => 20 + d * 3));
  return items;
};

test("the rule is written before the first sheet", () => {
  assert.deepEqual([MISS_DUEL.k, MISS_DUEL.minMornings, MISS_DUEL.claims[3], MISS_DUEL.claims[7]], [20, 10, "fadingOrJump", "fading"]);
  assert.deepEqual([...MISS_DUEL.horizons], [3, 7]);
});

test("a sheet holds item numbers and base orders only, and its text hashes the same every time", () => {
  const items = world(9);
  assert.equal(latestDay(items), day(8));
  const sheet = duelSheet(items, day(8));
  assert.equal(sheet.sides.ranking.length, 20);
  assert.ok(sheet.sides.ranking.every(([id]) => id.startsWith("j")), "the ranking takes the one-day jumps");
  assert.ok(sheet.sides.fadingOrJump.every(([id]) => id.startsWith("r")), "the other side leaves them out");
  const text = duelText(sheet);
  assert.equal(text, duelText(duelSheet(items, day(8))));
  assert.ok(/^miss-duel-1\|/.test(text) && !/[א-ת]/.test(text));
});

test("a morning is written once, graded once from the radar's own readings, and unread is never a miss", () => {
  let book = addSheet({}, duelSheet(world(9), day(8)), "h1");
  book = addSheet(book, { ...duelSheet(world(9), day(8)), pool: 1 }, "h2");
  assert.equal(book.sheets[day(8)].hash, "h1", "never written again");
  assert.deepEqual(gradeBook(book, world(11)).sheets[day(8)].grades, {}, "the due day and the day after must be read first");
  const later = world(13);
  delete later.j00;
  const graded = gradeBook(book, later).sheets[day(8)].grades[3];
  assert.equal(graded.ranking.hits, 0);
  assert.equal(graded.ranking.unread, 1);
  assert.equal(graded.ranking.of, 19);
  assert.equal(graded.fadingOrJump.hits, 20);
  const again = gradeBook(gradeBook(book, later), world(20)).sheets[day(8)].grades[3];
  assert.deepEqual(again, graded, "a grade is never changed");
});

test("the verdict: measuring under 10 graded mornings, a lead only by the rule", () => {
  const g = (r, x) => ({ ranking: { hits: r, of: 20, unread: 0 }, fadingOrJump: { hits: x, of: 20, unread: 0 }, fading: { hits: x, of: 20, unread: 0 } });
  const book = (n, r, x) => ({ sheets: Object.fromEntries(Array.from({ length: n }, (_, i) => [day(i), { grades: { 3: g(r, x) } }])) });
  assert.equal(duelVerdict(book(9, 5, 9), 3).state, "MEASURING");
  assert.equal(duelVerdict(book(10, 5, 9), 3).state, "LEADS");
  assert.equal(duelVerdict(book(10, 9, 5), 3).state, "NO_LEAD");
  assert.equal(duelVerdict(book(10, 5, 5), 3).state, "NO_LEAD");
  assert.ok(duelLines(book(3, 5, 9)).some((l) => l.includes("measuring")));
});

test("it runs every hunter morning, keeps only an encrypted file, and touches nothing of a radar", () => {
  const wf = readFileSync(new URL("../.github/workflows/radar-v3.yml", import.meta.url), "utf8");
  assert.ok(wf.includes("node scripts/radar-v3/miss-duel.mjs hunter-in hunter-out"));
  assert.ok(wf.includes("missduel.enc"));
  const src = readFileSync(new URL("../scripts/radar-v3/miss-duel.mjs", import.meta.url), "utf8") + readFileSync(new URL("../radar-v3/lib/missDuel.js", import.meta.url), "utf8");
  assert.ok(!/fetch\(|aeCall|writeFileSync\([^)]*stateDir/.test(src), "no network, nothing written into the radar's state");
});

test("the replay on the blind test's sample: a morning sees only its own readings, and totals add up", async () => {
  const { replayMorning, replayTotals } = await import("../scripts/radar-v3/miss-replay.mjs");
  const { rowsOf } = await import("../radar-v3/lib/missLab.js");
  const day = (n) => new Date(Date.parse("2026-11-25T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);
  const items = {};
  for (let i = 0; i < 150; i++) items[String(1000000 + i)] = Array.from({ length: 20 }, (_, k) => [day(k), 20 + k * (i % 7)]);
  const index = new Map(Object.entries(items).map(([id, s]) => [id, rowsOf(s)]));
  const a = replayMorning(items, index, day(10), 3);
  assert.ok(a && a.sides.ranking.of === 20);
  // Changing readings after the grading window leaves the morning as it was.
  const later = Object.fromEntries(Object.entries(items).map(([id, s]) => [id, s.map((r, k) => (k > 17 ? [r[0], 0] : r))]));
  const b = replayMorning(later, new Map(Object.entries(later).map(([id, s]) => [id, rowsOf(s)])), day(10), 3);
  assert.deepEqual(a, b);
  const t = replayTotals([a, a], "fading");
  assert.equal(t.mornings, 2);
  assert.equal(t.won + t.lost + t.tied, 2);
});
