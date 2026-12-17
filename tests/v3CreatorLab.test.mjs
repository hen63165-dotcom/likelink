// 🎥 The creators lab (radar-v3/lib/creatorLab.js): its rules hold, it sees no future, and in a made-up
// world where some creators always show the next demand first, it finds them.
import test from "node:test";
import assert from "node:assert/strict";
import { CREATOR, creatorRun, creatorVerdict, demandPair, firstShowings, phraseListings } from "../radar-v3/lib/creatorLab.js";

const day = (n) => new Date(Date.UTC(2026, 10, 1) + n * 86_400_000).toISOString().slice(0, 10);

function world() {
  const hauls = {}, pool = {}, items = {};
  let k = 0;
  const words = ["alpha", "bravo", "charlie", "delta", "echo", "foxtrot", "golf", "hotel", "india", "juliet", "kilo", "lima", "mike", "november", "oscar", "papa", "quebec", "romeo", "sierra", "tango", "uniform", "victor", "whiskey", "xray", "yankee", "zulu"];
  for (let start = 3; start <= 20; start++) {
    for (let j = 0; j < 14; j++) {
      const good = j < 5; // phrases the "scouts" show early: demand doubles over the next week
      const p = `${words[j]} ${words[(start + j) % 26]}x${start}`.replace(/\d/g, (c) => "abcdefghij"[c]);
      hauls[p] = { [day(start)]: good ? ["scout1", "scout2"] : [`c${j}`, `d${j}`] };
      const id = String(1000000 + k++);
      pool[id] = { title: `New ${p} cute`, first: day(start - 1) };
      items[id] = [];
      for (let t = start - 4; t <= start + 10; t++) {
        const o = good ? 20 * Math.pow(1.12, Math.max(0, t - start)) : (t < start ? 14 + (t - start + 4) * 1.5 : 20 + (t % 2));
        items[id].push([day(t), Math.round(o)]);
      }
    }
  }
  return { hauls, pool, items, today: day(32) };
}

test("phrases match whole adjacent words of a listing's title", () => {
  const m = phraseListings({ a: { title: "Mini Pocket Fan" }, b: { title: "pocket fanny pack" } }, new Set(["pocket fan"]));
  assert.deepEqual(m.get("pocket fan"), ["a"]);
});

test("demand is summed only over listings read on both days", () => {
  const items = { a: [[day(0), 10], [day(7), 30]], b: [[day(0), 50]] };
  assert.deepEqual(demandPair(["a", "b"], items, day(0), day(7)), { a: 10, b: 30, n: 1 });
});

test("the memory's first days are left out: their start may be older", () => {
  const { phrases } = firstShowings({ "old thing": { [day(0)]: ["c"] }, "new thing": { [day(5)]: ["c"] } });
  assert.equal(phrases.get("old thing").edge, true);
  assert.equal(phrases.get("new thing").edge, false);
});

test("in a world with true scouts the record finds them and beats the simple ranking", () => {
  const w = world();
  const v = creatorVerdict(creatorRun(w.hauls, w.pool, w.items, w.today, { h: 7 }));
  assert.ok(v.mornings >= 6, `mornings ${v.mornings}`);
  assert.ok(v.late.discoverer.rate > v.late.ranking.rate, JSON.stringify(v.late));
  assert.ok(v.provenAll.proven.rate > v.provenAll.rest.rate);
});

test("no future: changing readings after a morning's horizon leaves that morning as it was", () => {
  const w = world();
  const a = creatorRun(w.hauls, w.pool, w.items, w.today, { h: 7 });
  const first = a[0];
  const cut = Date.parse(`${first.d}T00:00:00Z`) + (7 + CREATOR.paceDays + 2) * 86_400_000;
  const items2 = Object.fromEntries(Object.entries(w.items).map(([id, s]) => [id, s.map(([d, o]) => [d, Date.parse(`${d}T00:00:00Z`) > cut ? o * 9 : o])]));
  const b = creatorRun(w.hauls, w.pool, items2, w.today, { h: 7 });
  // The first morning's own picks and grades may only use readings up to d + h (+ slack).
  assert.deepEqual(b.find((r) => r.d === first.d)?.v, first.v);
});

import { mergeCreatorMemory, memoryAsHauls } from "../radar-v3/lib/creatorLab.js";

test("the long memory keeps each phrase's first day and its early channels past the 21-day window", () => {
  let m = mergeCreatorMemory(null, { "pocket fan": { [day(0)]: ["a"], [day(1)]: ["b"], [day(9)]: ["c"] } }, day(9));
  assert.deepEqual(m.p["pocket fan"], [day(0), ["a", "b"]]);
  assert.equal(m.since, day(0));
  // Weeks later V1's window no longer holds day 0: the first day and early channels stay as kept.
  m = mergeCreatorMemory(m, { "pocket fan": { [day(30)]: ["z"] }, "new lamp": { [day(30)]: ["y"] } }, day(30));
  assert.deepEqual(m.p["pocket fan"], [day(0), ["a", "b"]]);
  assert.deepEqual(m.p["new lamp"], [day(30), ["y"]]);
  assert.equal(m.since, day(0));
  assert.deepEqual(memoryAsHauls(m)["pocket fan"], { [day(0)]: ["a", "b"] });
});

test("the long memory drops a phrase past its keep days and keeps no future", () => {
  const m = mergeCreatorMemory({ v: 1, since: day(0), p: { "old thing": [day(0), ["a"]] } }, {}, day(200));
  assert.equal(m.p["old thing"], undefined);
  assert.equal(mergeCreatorMemory(null, {}, "not a day"), null);
});
