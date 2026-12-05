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

test("the tables: the copy clock by age beside its control, the gate against the copies, each door's own share", () => {
  // sureL: listings that surely show the product; ctrlL: the same listings held against another product's picture.
  const row = (door, age, pass, margin, sureL, ctrlL, verdict = sureL >= 3 ? "KNOWN" : "UNCLEAR") => ({ door, age, band: bandOf(age), pass, margin, sureL, ctrlL, ctrlNearL: ctrlL + 2, verdict });
  const rows = [row("A", 5, true, 0.06, 0, 0), row("A", 8, false, 0.01, 1, 1), row("A", 100, true, 0.07, 4, 0), row("A", 200, true, 0.05, 1, 0), row("B", 3, true, 0.04, 5, 1), row("B", 10, false, 0.0, 3, 0), row("B", 300, false, 0.01, 0, 3), row("B", 400, false, 0.02, 0, 0)];
  const t = historyTables(rows);
  assert.equal(t.asked, 8);
  // The product's own picture and its control are counted the same way, side by side.
  assert.deepEqual(t.byBand.map((b) => [b.band, b.asked, b.real1, b.ctrl1, b.real3, b.ctrl3]), [["0-14", 4, 3, 2, 2, 0], ["15-60", 0, 0, 0, 0, 0], ["61-180", 1, 1, 0, 1, 0], ["181-365", 2, 1, 1, 0, 1], ["366+", 1, 0, 0, 0, 0]]);
  assert.equal(t.byBand[0].real3Pct, 50);
  assert.equal(t.byBand[1].real3Pct, null, "an empty band says nothing");
  assert.deepEqual([t.byGate.passed.asked, t.byGate.passed.real3, t.byGate.left.asked, t.byGate.left.real3], [4, 2, 4, 1]);
  // The margin against the copies, among products old enough to have been copied (over 60 days): one copied, three not.
  assert.deepEqual(t.auc, { value: 1, of: 4 });
  // The eye's own noise: how often another product's picture "finds" a listing among these.
  assert.deepEqual(t.noise, { asked: 8, sure1: 37.5, sure3: 12.5, near3: 37.5, like: { of: 0, sure1: null, sure3: null, near3: null } });
  // The hard control: each product's nearest look-alike of its own kind, counted the same way where there is one.
  const liked = historyTables(rows.map((r, k) => ({ ...r, likeL: k % 2 ? 3 : 0, likeNearL: k % 2 ? 4 : 1 })));
  assert.deepEqual(liked.noise.like, { of: 8, sure1: 50, sure3: 50, near3: 50 });
  assert.deepEqual([liked.all.likeOf, liked.all.like3, liked.all.like3Pct], [8, 4, 50]);
  // A door whose products of this fortnight are already in the stores is a shop that resells.
  const b = t.byDoor.find((d) => d.door === "B");
  assert.deepEqual([b.young.asked, b.young.real3, b.young.ctrl3], [2, 2, 0]);
  assert.equal(t.byDoor.find((d) => d.door === "A").young.real3, 0);
  assert.deepEqual([t.all.sold, t.all.unclear], [3, 5]);
});

test("a look back, said as one; the log holds counts and doors only, the rows go to the sealed file", () => {
  const src = readFileSync("scripts/radar-v3/history-eval.mjs", "utf8");
  assert.match(src, /A LOOK BACK on today's readings, never a sealed result/);
  assert.match(src, /sealView\(result, pem\)/);
  // No line that is said (logged) carries a product's title, name or link.
  for (const line of src.split("\n").filter((l) => /\bsay\(|console\.log\(/.test(l))) assert.ok(!/\.title|\bit\.t\b|\.link\b|\.name\b|queries/.test(line), line.slice(0, 120));
  // The noise floor is measured in the same run, against another product's picture of another door.
  assert.match(src, /other\.door !== me\.door/);
  // …and against the product's nearest look-alike, which is never the thing itself (under the "may be it" line).
  assert.match(src, /sim < EYE\.near && \(!best \|\| sim > best\.sim\)/);
  assert.match(src, /historyTables\(tabled\)/);
  // It never holds a key of its own and never asks YouTube itself.
  assert.ok(!/API_KEY|googleapis|youtube\.com/i.test(src));
});
