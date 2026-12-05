// 🕰️ The history test (scripts/radar-v3/history-eval.mjs). The owner, 5.12: "the hunter still has no
// graded candidate… find the way". A pick is graded only on its day; a maker's shop, though, dates every
// product it ever released. So the hunter's own reading (picture, words, wow gate, the store by name and
// by picture) is made of the makers' past products, and the marketplace's answer today is their grade.
// A look back, never a sealed result. These tests pin its arithmetic and that it prints no product.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { BANDS, askingOrder, bandName, bandOf, historyTables, newestFirst } from "../scripts/radar-v3/history-eval.mjs";

test("the ages: five bands, from a product of this fortnight to one over a year old", () => {
  assert.deepEqual(BANDS.map((_, k) => bandName(k)), ["0-14", "15-60", "61-180", "181-365", "366+"]);
  assert.deepEqual([0, 14, 15, 60, 61, 180, 181, 365, 366, 2000].map(bandOf), [0, 0, 1, 1, 2, 2, 3, 3, 4, 4]);
});

test("a shop's feed is newest first when its days never go forward", () => {
  assert.equal(newestFirst(["2026-12-04", "2026-12-04", "2026-11-30", "2026-10-01"]), 1);
  assert.equal(newestFirst(["2026-01-01", "2026-06-01", "2026-03-01", "2026-12-01"]), 0.33);
  assert.equal(newestFirst(["2026-12-04"]), null, "too few to say");
});

test("the order of asking: every age and every door get their turn, the gate's passes and its leaves alike", () => {
  const it = (link, door, band, pass) => ({ link, door, band, pass });
  const items = [it("a1", "A", 0, true), it("a2", "A", 0, true), it("a3", "A", 0, true), it("b1", "B", 0, true), it("a4", "A", 0, false), it("c1", "C", 3, true), it("c2", "C", 3, false)];
  const order = askingOrder(items);
  assert.equal(order.length, items.length);
  // The first round takes one of every (age, gate) cell before any cell gets a second.
  assert.deepEqual(new Set(order.slice(0, 4)), new Set(["a4", "a1", "c2", "c1"]));
  // Inside a cell the doors take turns: B's one product is asked before A's second.
  assert.ok(order.indexOf("b1") < order.indexOf("a2"));
});

test("the tables: the copy clock by age, the gate against the copies, each door's own share", () => {
  const row = (door, age, pass, margin, stores, verdict = stores >= 3 ? "KNOWN" : "UNCLEAR") => ({ door, age, band: bandOf(age), pass, margin, stores, verdict });
  const rows = [row("A", 5, true, 0.06, 0), row("A", 8, false, 0.01, 0), row("A", 100, true, 0.07, 4), row("A", 200, true, 0.05, 1), row("B", 3, true, 0.04, 5), row("B", 10, false, 0.0, 2), row("B", 300, false, 0.01, 0), row("B", 400, false, 0.02, 0)];
  const t = historyTables(rows);
  assert.equal(t.asked, 8);
  assert.deepEqual(t.byBand.map((b) => [b.band, b.asked, b.inOne, b.inThree]), [["0-14", 4, 2, 1], ["15-60", 0, 0, 0], ["61-180", 1, 1, 1], ["181-365", 2, 1, 0], ["366+", 1, 0, 0]]);
  assert.equal(t.byBand[0].inOnePct, 50);
  assert.equal(t.byBand[1].inOnePct, null, "an empty band says nothing");
  assert.deepEqual([t.byGate.passed.asked, t.byGate.passed.inOne, t.byGate.left.asked, t.byGate.left.inOne], [4, 3, 4, 1]);
  // The margin against the copies, among products old enough to have been copied (over 60 days): 2 copied, 2 not.
  assert.deepEqual(t.auc, { value: 1, of: 4 });
  // A door whose products of this fortnight are already in the stores is a shop that resells.
  const b = t.byDoor.find((d) => d.door === "B");
  assert.deepEqual([b.young.asked, b.young.inOne], [2, 2]);
  assert.deepEqual([t.byDoor.find((d) => d.door === "A").young.inOne], [0]);
});

test("a look back, said as one; the log holds counts and doors only, the rows go to the sealed file", () => {
  const src = readFileSync("scripts/radar-v3/history-eval.mjs", "utf8");
  assert.match(src, /A LOOK BACK on today's readings, never a sealed result/);
  assert.match(src, /sealView\(result, pem\)/);
  // No line that is said (logged) carries a product's title, name or link.
  for (const line of src.split("\n").filter((l) => /\bsay\(|console\.log\(/.test(l))) assert.ok(!/\.title|\bit\.t\b|\.link\b|\.name\b|queries/.test(line), line.slice(0, 120));
  // It never holds a key of its own and never asks YouTube itself.
  assert.ok(!/API_KEY|googleapis|youtube\.com/i.test(src));
});
