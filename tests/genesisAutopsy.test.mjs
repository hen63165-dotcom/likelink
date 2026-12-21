// EXP-016: the autopsy's contenders and decision, pinned. No day sees its future; the protocol block is pinned.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { scoresOf, wilson, autopsy, autopsyLists, autopsyLines, ORDER } from "../research/lib/genesisAutopsy.mjs";
import { firstSeen } from "../research/lib/winnerStudy.js";

const day = (i) => new Date(Date.UTC(2026, 10, 1) + i * 86_400_000).toISOString().slice(0, 10);
function memory(days = 34, n = 60) {
  const byDay = {};
  for (let i = 0; i < days; i++) {
    const o = {}, p = {};
    for (let k = 0; k < n; k++) {
      const id = `x${String(k).padStart(3, "0")}`;
      const grow = k % 6 === 0 ? 1.12 : k % 5 === 0 ? 1.03 : 1.0;
      o[id] = Math.round((12 + k) * Math.pow(grow, i));
      p[id] = 20 + k;
    }
    byDay[day(i)] = { o, p };
  }
  return byDay;
}

test("the protocol block is the one EXP-016 pins", () => {
  const src = readFileSync("research/lib/genesisAutopsy.mjs", "utf8");
  const exp = JSON.parse(readFileSync("research/experiments/EXP-016.json", "utf8"));
  assert.equal(createHash("sha256").update(src.slice(0, src.indexOf("import {"))).digest("hex"), exp.protocol_sha256);
});

test("scores: a flat listing is not ranked by linear; a pace that doubles has a positive margin", () => {
  assert.equal(scoresOf({ b: 50, b3: 50, b10: 50 }).linear, null);
  assert.ok(scoresOf({ b: 40, b3: 20, b10: 15 }).linear > 0);
  assert.ok(scoresOf({ b: 110, b3: 100, b10: 90 }).linear < 0);
  assert.ok(scoresOf({ b: 12, b3: 10 }).shrunk < Math.log(12 / 10) / 3);
  assert.deepEqual(scoresOf({ b: 12, b3: null }), { linear: null, kin: null, shrunk: null });
});

test("wilson interval holds the share", () => {
  const w = wilson(5, 50);
  assert.ok(w.lo < 0.1 && w.hi > 0.1);
  assert.equal(wilson(0, 0), null);
});

test("a morning's lists never change when later days change", () => {
  const a = memory(), b = memory();
  const d = day(14);
  for (let i = 15; i < 34; i++) for (const id of Object.keys(b[day(i)].o)) b[day(i)].o[id] = i === 21 ? b[day(i)].o[id] : 999;
  const opt = (m) => ({ first: firstSeen(m), memStart: day(0) });
  const A = autopsyLists(a, d, opt(a)), B = autopsyLists(b, d, opt(b));
  for (const k of ["linear", "kin", "shrunk", "vote", "momentum3", "radar"]) assert.deepEqual(A.lists[k], B.lists[k], k);
});

test("the look back runs, chooses on development only and prints counts", () => {
  const r = autopsy(memory());
  assert.ok(r.mornings > 4);
  assert.ok(["LEADS_LOOK_BACK", "BEHIND", "NOT_PROVEN"].includes(r.decision.verdict));
  if (r.decision.chosen) assert.ok(ORDER.includes(r.decision.chosen));
  assert.ok(r.rootCause.ceiling.picks === r.evaluation.n * 20);
  const lines = autopsyLines(r).join("\n");
  assert.ok(!/x0\d\d/.test(lines), "no listing id in the log");
});
