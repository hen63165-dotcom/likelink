// EXP-019: the protocol is pinned before the run; an arrival needs two readings in a row; a kind counts once; a
// small side is inconclusive, never proven.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import crypto from "node:crypto";
import { AL, arrivalLab, holm, kindCase } from "../research/lib/arrivalLab.mjs";

const exp = JSON.parse(fs.readFileSync("research/experiments/EXP-019.json", "utf8"));
const day = (i) => new Date(Date.UTC(2026, 10, 14 + i)).toISOString().slice(0, 10);
const quiet = (i, world = 5) => ({ d: day(i), il: 0, yt: 0, world });
const here = (i) => ({ d: day(i), il: 5, yt: 5, world: 5 });

test("the protocol text is the registered one", () => {
  const s = fs.readFileSync("research/lib/arrivalLab.mjs", "utf8");
  assert.equal(crypto.createHash("sha256").update(s.slice(0, s.indexOf("import {"))).digest("hex"), exp.protocol_sha256);
});

test("an arrival needs two readings in a row, inside the horizon; one flicker is never an arrival", () => {
  const base = Array.from({ length: 20 }, (_, i) => quiet(i));
  assert.equal(kindCase(base).arrived, false);
  const flick = base.map((r, i) => (i === 5 ? here(5) : r));
  assert.equal(kindCase(flick).arrived, false);
  const real = base.map((r, i) => (i === 5 || i === 6 ? here(i) : r));
  const c = kindCase(real);
  assert.equal(c.arrived, true);
  assert.equal(c.days, 5);
  assert.equal(c.W, true);
  assert.equal(c.D, null);
  const late = base.map((r, i) => (i >= 16 ? here(i) : r));
  assert.equal(kindCase(late).arrived, false);
});

test("a kind without a quiet day followed by the whole horizon is left out", () => {
  assert.equal(kindCase(Array.from({ length: 10 }, (_, i) => quiet(i))), null);
  assert.equal(kindCase(Array.from({ length: 20 }, (_, i) => here(i))), null);
});

test("demand is read only from items in both store readings", () => {
  const aw = Array.from({ length: 30 }, (_, i) => quiet(i));
  const anchor = kindCase(aw).anchor;
  const i0 = aw.findIndex((r) => r.d === anchor);
  assert.equal(i0, 0);
  const aw2 = aw.slice(0).map((r, i) => (i < 8 ? here(i) : r));
  const rd = [{ d: day(1), top: [["1", 100], ["2", 50]] }, { d: day(8), top: [["1", 130], ["3", 999]] }];
  assert.equal(kindCase(aw2, rd).D, true);
  rd[1].top[0][1] = 104;
  assert.equal(kindCase(aw2, rd).D, false);
});

test("a small side is inconclusive whatever it shows; Holm never lowers a p", () => {
  const awareness = {};
  for (let k = 0; k < 10; k++) awareness[`a${k}`] = Array.from({ length: 20 }, (_, i) => (i === 3 || i === 4 ? here(i) : quiet(i)));
  for (let k = 0; k < 10; k++) awareness[`b${k}`] = Array.from({ length: 20 }, (_, i) => quiet(i, 0));
  const r = arrivalLab(awareness, {});
  assert.equal(r.anchored, 20);
  assert.equal(r.arrived, 10);
  assert.equal(r.tests.W.verdict, "INCONCLUSIVE");
  assert.ok(AL.MIN > 10);
  assert.deepEqual(holm([0.01, 0.04, 0.03]).map((x) => +x.toFixed(2)), [0.03, 0.06, 0.06]);
});
