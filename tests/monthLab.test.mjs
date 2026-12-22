// EXP-020: the protocol is pinned before the run; a list reads only days up to its morning; unread is never
// counted; a listing counts once; a lead needs lift, Fisher and mornings together.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import crypto from "node:crypto";
import { ML, monthLab, monthMorning } from "../research/lib/monthLab.mjs";

const exp = JSON.parse(fs.readFileSync("research/experiments/EXP-020.json", "utf8"));
const day = (i) => new Date(Date.UTC(2026, 10, 1 + i)).toISOString().slice(0, 10);

function memory({ steadyWins = true, days = 60, n = 40 } = {}) {
  const byDay = {};
  for (let i = 0; i < days; i++) {
    const o = {};
    for (let k = 0; k < n; k++) {
      // spikes: a jump in the last 3 days that fades; steady: a few percent a day, kept.
      o[`spike${k}`] = (100 + k) * (i % 14 < 7 ? 3 : 1);
      o[`steady${k}`] = Math.round((100 + k) * (steadyWins ? 1.03 : 1.001) ** i);
    }
    byDay[day(i)] = { o };
  }
  return byDay;
}

test("the protocol text is the registered one", () => {
  const s = fs.readFileSync("research/lib/monthLab.mjs", "utf8");
  assert.equal(crypto.createHash("sha256").update(s.slice(0, s.indexOf("import {"))).digest("hex"), exp.protocol_sha256);
});

test("a morning needs d-7, d-3 and d+28; its lists never read a later day", () => {
  const m = memory();
  assert.equal(monthMorning(m, day(3)), null);
  assert.equal(monthMorning(m, day(40)), null);
  const a = monthMorning(m, day(20));
  const later = structuredClone(m);
  for (let i = 21; i < 48; i++) for (const id of Object.keys(later[day(i)].o)) later[day(i)].o[id] = 1;
  const b = monthMorning(later, day(20));
  for (const k of Object.keys(a.lists)) assert.deepEqual(a.lists[k].map((p) => p.id), b.lists[k].map((p) => p.id));
  assert.ok(a.lists.rank.length === ML.top);
});

test("no reading on d+28 is unread: never a hit, never a miss", () => {
  const m = memory();
  const d = day(20), t = day(48);
  for (const id of Object.keys(m[t].o)) if (id.startsWith("steady")) delete m[t].o[id];
  const e = monthMorning(m, d);
  assert.ok(e.lists.steady.every((p) => !p.on && !p.win));
});

test("steady growth that holds for a month leads; when nothing holds, nothing is proven", () => {
  const r = monthLab(memory());
  assert.equal(r.decision.chosen, "steady");
  assert.equal(r.decision.verdict, "LEADS_LOOK_BACK");
  assert.ok(r.evaluationTable.steady.listings <= 40);
  const flat = monthLab(memory({ steadyWins: false }));
  assert.notEqual(flat.decision.verdict, "LEADS_LOOK_BACK");
});
