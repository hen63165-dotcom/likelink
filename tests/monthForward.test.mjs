// EXP-021: the protocol is pinned before any outcome existed; only the registered mornings count; it waits until
// all twenty are graded; a lead needs lift, Fisher, mornings and thirty listings a side together.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import crypto from "node:crypto";
import { MF, monthForward } from "../research/lib/monthForward.mjs";

const exp = JSON.parse(fs.readFileSync("research/experiments/EXP-021.json", "utf8"));
const day = (i) => new Date(Date.UTC(2026, 10, 1 + i)).toISOString().slice(0, 10);
function memory(days, steady = 1.03) {
  const byDay = {};
  for (let i = 0; i < days; i++) {
    const o = {};
    for (let k = 0; k < 40; k++) { o[`spike${k}`] = (100 + k) * (i % 14 < 7 ? 3 : 1); o[`steady${k}`] = Math.round((100 + k) * steady ** i); }
    byDay[day(i)] = { o };
  }
  return byDay;
}

test("the protocol text is the registered one, and its mornings end after the registration day", () => {
  const s = fs.readFileSync("research/lib/monthForward.mjs", "utf8");
  assert.equal(crypto.createHash("sha256").update(s.slice(0, s.indexOf("import {"))).digest("hex"), exp.protocol_sha256);
  const firstOutcome = new Date(Date.parse(`${MF.from}T00:00:00Z`) + 28 * 86400000).toISOString().slice(0, 10);
  assert.ok(firstOutcome > exp.registered);
});

test("it waits until all twenty mornings have their outcome", () => {
  const r = monthForward(memory(60)); // memory ends 30.12: only mornings up to 2.12 have d + 28
  assert.ok(r.mornings > 0 && r.mornings < MF.mornings);
  assert.equal(r.verdict, "WAITING");
});

test("with every outcome in: a held lead LEADS, no difference is NOT_PROVEN; mornings outside the window never count", () => {
  const full = monthForward(memory(75));
  assert.equal(full.mornings, MF.mornings);
  assert.equal(full.verdict, "LEADS");
  assert.equal(monthForward(memory(75, 1.001)).verdict, "NOT_PROVEN");
});
