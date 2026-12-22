// EXP-017: the embryo pool, pinned. No list sees its future; the protocol block is pinned; the log holds no id.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { embryo, embryoMorning, embryoLines } from "../research/lib/genesisEmbryo.mjs";
import { firstSeen } from "../research/lib/winnerStudy.js";

const day = (i) => new Date(Date.UTC(2026, 10, 1) + i * 86_400_000).toISOString().slice(0, 10);
function memory(days = 34, n = 80) {
  const byDay = {};
  for (let i = 0; i < days; i++) {
    const o = {}, p = {};
    for (let k = 0; k < n; k++) {
      const id = `x${String(k).padStart(3, "0")}`;
      const start = k % 20;
      if (i < start) continue;
      const grow = k % 4 === 0 ? 1.25 : 1.0;
      o[id] = Math.round((2 + (k % 7)) * Math.pow(grow, i - start));
      p[id] = 10 + k;
    }
    byDay[day(i)] = { o, p };
  }
  return byDay;
}

test("the protocol block is the one EXP-017 pins", () => {
  const src = readFileSync("research/lib/genesisEmbryo.mjs", "utf8");
  const exp = JSON.parse(readFileSync("research/experiments/EXP-017.json", "utf8"));
  assert.equal(createHash("sha256").update(src.slice(0, src.indexOf("import {"))).digest("hex"), exp.protocol_sha256);
});

test("the pool is 3..9 orders, a hit is 20 or more on time, unread is neither", () => {
  const m = memory();
  const e = embryoMorning(m, day(10), firstSeen(m));
  for (const k of Object.keys(e.lists)) for (const p of e.lists[k]) assert.ok(p.b >= 3 && p.b < 10);
  const byDay = { [day(0)]: { o: { a: 5, b: 6, c: 7 } }, [day(7)]: { o: { a: 25, b: 12 } } };
  const x = embryoMorning(byDay, day(0), firstSeen(byDay));
  const row = (id) => x.lists.size.find((p) => p.id === id);
  assert.equal(row("a").win, true);
  assert.equal(row("b").win, false);
  assert.equal(row("c").on, false);
});

test("a morning's lists never change when later days change", () => {
  const a = memory(), b = memory();
  for (let i = 12; i < 34; i++) if (i !== 17) for (const id of Object.keys(b[day(i)].o)) b[day(i)].o[id] = 1;
  const ids = (e) => Object.fromEntries(Object.entries(e.lists).map(([k, l]) => [k, l.map((p) => p.id)]));
  assert.deepEqual(ids(embryoMorning(a, day(10), firstSeen(a))), ids(embryoMorning(b, day(10), firstSeen(a))));
});

test("the look back runs and prints counts only", () => {
  const r = embryo(memory());
  assert.ok(["LEADS_LOOK_BACK", "BEHIND", "NOT_PROVEN"].includes(r.decision.verdict));
  assert.ok(r.visibility.seenBefore <= r.visibility.winners);
  assert.ok(!/x0\d\d/.test(embryoLines(r).join("\n")));
});
