// The scarcity watch (the owner, 22.12): names people type after "restock" / "where to buy" / "sold out", kept
// with the first day each was offered. Pinned here: unread is never "offered nothing"; nothing is a spark before
// a seed has three mornings of memory; a find needs two mornings; a day is merged once; it stands beside the
// radars and loads nothing of them.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { SCARCITY, findName, mergeMorning, questions, sealText, thingOf } from "../scarcity/lib/scarcity.js";

const day = (i) => new Date(Date.UTC(2026, 11, 22 + i)).toISOString().slice(0, 10);
const ans = (seed, list) => ({ seed, q: `${seed} n`, completions: list });

test("the thing asked about: the asking words, stores and years leave; an empty rest is nothing", () => {
  assert.equal(thingOf("where to buy needohs near me", "where to buy"), "needohs");
  assert.equal(thingOf("restock needoh", "restock"), "needoh");
  assert.equal(thingOf("sold out squishy toy", "sold out"), "squishy toy");
  assert.equal(thingOf("restock near me", "restock"), null);
  assert.equal(thingOf("restock notification app", "restock"), null);
  assert.equal(thingOf("walmart toy restock days", "restock"), "toy");
  assert.equal(thingOf("something else entirely", "restock"), null);
});

test("one morning asks every seed with every first letter, in one market", () => {
  const q = questions();
  assert.equal(q.length, SCARCITY.seeds.length * 26);
  assert.ok(q.some((x) => x.q === "where to buy n"));
});

test("warm-up: the first three mornings only fill the memory; a name new after them is a spark; two mornings make a find", () => {
  let s = null, r;
  for (let i = 0; i < 3; i++) { r = mergeMorning(s, day(i), [ans("restock", ["restock switch console"])]); s = r.state; assert.deepEqual(r.sparks, []); }
  r = mergeMorning(s, day(3), [ans("restock", ["restock switch console", "restock needoh"])]); s = r.state;
  assert.deepEqual(r.sparks, ["needoh"]);
  assert.deepEqual(r.finds, []);
  r = mergeMorning(s, day(4), [ans("restock", ["restock needoh"])]); s = r.state;
  assert.deepEqual(r.finds, ["needoh"]);
  assert.deepEqual(findName(s, "needoh"), [{ name: "needoh", first: day(3), last: day(4), mornings: 2, spark: true, find: day(4) }]);
  // The old name was there before the warm-up ended: never a spark, never a find.
  assert.equal(findName(s, "switch")[0].spark, false);
});

test("unread is never 'offered nothing': an unread morning adds no memory and no day", () => {
  const a = mergeMorning(null, day(0), [{ seed: "restock", q: "restock n", completions: null }]);
  assert.equal(a.read, 0);
  assert.deepEqual(a.state.days, []);
  assert.equal(a.state.seeds.restock, undefined);
});

test("a day is merged once; the seal text is the day's new names, sorted", () => {
  const a = mergeMorning(null, day(0), [ans("restock", ["restock zeta toy", "restock alpha toy"])]);
  const b = mergeMorning(a.state, day(0), [ans("restock", ["restock other thing"])]);
  assert.equal(b.repeated, true);
  assert.deepEqual(Object.keys(b.state.names).sort(), ["alpha toy", "zeta toy"]);
  assert.equal(sealText(day(0), a.state), `scarcity|${day(0)}|${SCARCITY.version}\nalpha toy\nzeta toy`);
});

test("beside the radars: it loads nothing of them and names no store account or key", () => {
  for (const f of ["scarcity/lib/scarcity.js", "scripts/scarcity/watch.mjs"]) {
    const src = fs.readFileSync(f, "utf8");
    assert.ok(!/from "\.\.\/\.\.\/(src|radar-v2|radar-v3|memory)\//.test(src), f);
    assert.ok(!/ALIEXPRESS|YOUTUBE_API_KEY|AUTOPILOT_SECRET/.test(src), f);
  }
});
