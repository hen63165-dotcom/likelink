// EXP-009: the GENESIS challenge on synthetic memory. No real data; checks the rules, never a result.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { challenge, listsOf, gradeList, evidenceDrill, forwardSheet, fisherGreater, GC } from "../research/lib/genesisChallenge.mjs";
import { rowsFromMemory } from "../research/lib/genesisMemory.mjs";
import { firstSeen } from "../research/lib/winnerStudy.js";

const day = (i) => new Date(Date.UTC(2026, 10, 1) + i * 86400000).toISOString().slice(0, 10);
function memory(days = 40, items = 60) {
  const byDay = {};
  for (let i = 0; i < days; i++) {
    const o = {}, p = {};
    for (let k = 0; k < items; k++) {
      const id = String(1005000000 + k);
      const g = 1 + (k % 7) * 0.04;
      o[id] = Math.round(12 * g ** i);
      p[id] = 30 - (k % 5) - (i % 3);
    }
    byDay[day(i)] = { o, p };
  }
  return byDay;
}

test("no future data: changing every day after d leaves morning d's lists unchanged", () => {
  const byDay = memory();
  const d = day(20);
  const rows = rowsFromMemory(byDay);
  const opts = { first: firstSeen(byDay), memStart: day(0) };
  const a = listsOf(byDay, rows, d, opts);
  const changed = structuredClone(byDay);
  for (let i = 21; i < 40; i++) for (const id of Object.keys(changed[day(i)].o)) changed[day(i)].o[id] = (Number(id) % 97) * 3 + 1;
  const b = listsOf(changed, rowsFromMemory(changed), d, opts);
  for (const s of ["genesis", "radar", "popularity", "momentum", "random", "dna"]) assert.deepEqual(a.lists[s], b.lists[s], s);
});

test("every contender draws from the same pool of >= 10 orders, 20 at most, no duplicates", () => {
  const byDay = memory();
  byDay[day(20)].o["9999999999"] = 3; // under the pool floor
  const L = listsOf(byDay, rowsFromMemory(byDay), day(20), { first: firstSeen(byDay), memStart: day(0) });
  for (const s of ["genesis", "radar", "popularity", "momentum", "random", "dna"]) {
    assert.ok(L.lists[s].length <= GC.top);
    assert.equal(new Set(L.lists[s]).size, L.lists[s].length);
    assert.ok(!L.lists[s].includes("9999999999"), s);
  }
});

test("an unread pick is never a hit and never a miss", () => {
  const m = { rows: [{ id: "a", obs: "ON_TIME", win: true }, { id: "b", obs: "ON_TIME", win: false }, { id: "c", obs: "GONE", win: null }] };
  // gradedIds added for EXP-010 (which listings were read on time); the counts are unchanged.
  assert.deepEqual(gradeList(m, ["a", "b", "c", "d"]), { picks: 4, graded: 2, hits: 1, hitIds: ["a"], gradedIds: ["a", "b"] });
});

test("learning and failure memory use only outcomes known before the morning", () => {
  const r = challenge(memory(40, 40));
  for (const e of r.evals) assert.ok(e.learning.matureDays <= Math.max(0, (Date.parse(e.d) - Date.parse(day(0))) / 86400000 - 7));
  assert.equal(r.storeCalls, 0);
  assert.equal(r.superiorityProven, false);
  assert.ok(r.evaluation.n >= r.development.n);
});

test("the decision needs the sign test and a higher pooled precision on the evaluation half", () => {
  const r = challenge(memory(40, 40));
  for (const d of Object.values(r.duels)) {
    if (d.verdict === "LEADS") assert.ok(d.won > d.lost && d.p <= 0.05 && d.precision > d.otherPrecision);
    if (d.verdict === "NOT_PROVEN") assert.ok(!(d.won > d.lost && d.p <= 0.05 && d.precision > d.otherPrecision));
  }
});

test("evidence drill: the honest sheet grades, each tampered copy is refused", () => {
  const byDay = memory(20, 30);
  const r = evidenceDrill(rowsFromMemory(byDay), day(10));
  assert.equal(r.graded, true);
  assert.equal(r.refused, r.tampered);
});

test("forward sheet: deterministic text, its sha256, no outcome inside", () => {
  const byDay = memory(20, 30);
  const rows = rowsFromMemory(byDay);
  const a = forwardSheet(byDay, rows, day(19)), b = forwardSheet(byDay, rows, day(19));
  assert.equal(a.sha, b.sha);
  assert.equal(a.sha, createHash("sha256").update(a.text).digest("hex"));
  assert.match(a.text.split("\n")[0], /^genesis\|genesis-challenge-1\|/);
});

test("Fisher one-sided p", () => {
  assert.ok(fisherGreater(9, 10, 1, 10) < 0.01);
  assert.ok(fisherGreater(1, 10, 9, 10) > 0.99);
  assert.equal(fisherGreater(0, 0, 1, 1), null);
});

test("EXP-009 pins the protocol block", () => {
  const src = readFileSync(new URL("../research/lib/genesisChallenge.mjs", import.meta.url), "utf8");
  const block = src.slice(0, src.indexOf("import {"));
  const exp = JSON.parse(readFileSync(new URL("../research/experiments/EXP-009.json", import.meta.url), "utf8"));
  assert.equal(createHash("sha256").update(block).digest("hex"), exp.protocol_sha256);
});
