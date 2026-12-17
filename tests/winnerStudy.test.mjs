// 🔬 The winner study (research/lib/winnerStudy.js; EXP-004, EXP-005). What must hold: a missing reading is never a
// zero, a loss or a win; features use only readings on or before the morning; H-AGE14 runs only on mornings past
// the age censoring; the development half never decides; the protocol is pinned by both registrations; and
// nothing of it touches an engine.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { morning, signTest, winnerStudy, WS } from "../research/lib/winnerStudy.js";
import { protocolHash } from "../scripts/research/winner-study.mjs";
import { shortPaceStudy } from "../research/lib/shortPace.js";
import { createHash } from "node:crypto";

const add = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
function memory() {
  const by = {};
  const start = "2026-11-01";
  for (let i = 0; i < 40; i++) by[add(start, i)] = { o: {}, p: {} };
  for (let i = 0; i < 40; i++) {
    const d = add(start, i);
    by[d].o.old = 100 + i;               // long listed, flat
    by[d].o.fast = 10 * 2 ** (i / 7);    // doubles every week from the first day
    if (i >= 20) by[d].o.young = Math.round(10 * 2 ** ((i - 20) / 7)); // met on day 20, doubles weekly
    if (i <= 22) by[d].o.gone = 50;      // never read again after day 22
    if (i !== 29) by[d].o.gap = 40;      // read on every day but one
    by[d].p.old = 30;
  }
  return by;
}

test("a missing reading is classified by what the memory shows, never a zero or a loss", () => {
  const o = Object.fromEntries(morning(memory(), "2026-11-23").rows.map((r) => [r.id, r]));
  assert.equal(o.gone.obs, "GONE");
  const s = Object.fromEntries(morning(memory(), "2026-11-20").rows.map((r) => [r.id, r]));
  assert.equal(s.gone.obs, "STALE_BEFORE", "read again before the target day only");
  assert.equal(s.gone.last, 50);
  assert.equal(o.gone.win, null);
  const m2 = morning(memory(), "2026-11-23"); // target 30.11 = day 29, the gap
  const g = m2.rows.find((r) => r.id === "gap");
  assert.equal(g.obs, "LATE");
  assert.equal(g.win, null);
});

test("features use only readings on or before the morning, and H-AGE14 waits for the censoring", () => {
  const by = memory();
  const early = morning(by, "2026-11-05");
  assert.equal(early.lists.age14, null, "under 14 days of memory the age is censored");
  const m = morning(by, "2026-11-24");
  const young = m.rows.find((r) => r.id === "young");
  assert.equal(young.age, 3);
  const later = JSON.parse(JSON.stringify(by));
  for (const d of Object.keys(later)) if (d > "2026-11-24") for (const id of Object.keys(later[d].o)) later[d].o[id] *= 7;
  const a = morning(by, "2026-11-24"), b = morning(later, "2026-11-24");
  assert.deepEqual(a.lists.rank.map((r) => r.id), b.lists.rank.map((r) => r.id), "a later reading never changes the morning's lists");
});

test("the study: development reported apart, decision by the sign test, the future apart", () => {
  const r = winnerStudy(memory(), { registeredOn: "2026-12-05" });
  assert.ok(r.mornings > 20);
  assert.ok(r.exp005.development.mornings >= 1 && r.exp005.decision.mornings >= 1);
  assert.ok(["LEADS", "BEHIND", "NOT_PROVEN", "NO_MORNINGS"].includes(r.exp005.decision.verdict));
  assert.equal(signTest(5, 0).toFixed(4), "0.0625");
  assert.equal(signTest(0, 0), null);
});

test("both registrations pin the protocol, and nothing of the study loads an engine", () => {
  for (const id of ["EXP-004", "EXP-005"]) {
    const exp = JSON.parse(readFileSync(`research/experiments/${id}.json`, "utf8"));
    assert.equal(exp.protocol_sha256, protocolHash(), id);
    assert.equal(exp.promotion.startsWith("none"), true);
  }
  const src = readFileSync("research/lib/winnerStudy.js", "utf8");
  assert.doesNotMatch(src, /from\s+["'][^"']*(src\/lib|radar-v2|radar-v3|scripts\/catalog)/);
  assert.equal(WS.line, 100);
});

test("EXP-006 H-SHORT: pinned, and graded on the same mornings as the simple ranking", () => {
  const text = readFileSync("research/lib/shortPace.js", "utf8").split("import {")[0];
  const exp = JSON.parse(readFileSync("research/experiments/EXP-006.json", "utf8"));
  assert.equal(exp.protocol_sha256, createHash("sha256").update(text).digest("hex"));
  const r = shortPaceStudy(memory(), { registeredOn: "2026-12-05" });
  assert.ok(r.decision.mornings >= 1);
  assert.equal(r.decision.rank.graded >= 0, true);
});
