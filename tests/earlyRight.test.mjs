// EXP-018: the protocol is pinned before the data; the reader counts only early, on-time picks
// of sheets sealed from the registered day, and never calls a short record proven.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import crypto from "node:crypto";
import { earlyRight, sideOf, ER } from "../research/lib/earlyRight.mjs";

const exp = JSON.parse(fs.readFileSync("research/experiments/EXP-018.json", "utf8"));
const row = (side, early, grade) => ({ side, early, store: { 3: { grade } } });
const sheet = (d, a, b, opened = true) => ({ d, opened, rows: [
  ...Array.from({ length: 3 }, (_, i) => row("council", true, i < a ? "HIT" : "MISS")),
  ...Array.from({ length: 3 }, (_, i) => row("gated", true, i < b ? "HIT" : "MISS")),
  row("council", false, "HIT"), row("council", true, "OPEN"), row("rank", true, "HIT")] });
const day = i => `2027-01-${String(i + 1).padStart(2, "0")}`;

test("the protocol text is the registered one", () => {
  const s = fs.readFileSync("research/lib/earlyRight.mjs", "utf8");
  const h = crypto.createHash("sha256").update(s.slice(0, s.indexOf("import {"))).digest("hex");
  assert.equal(h, exp.protocol_sha256);
  assert.equal(ER.FROM, "2026-12-23");
});

test("only early picks with a HIT or MISS count", () => {
  assert.deepEqual(sideOf(sheet(day(0), 2, 1), "council", 3), { n: 3, hits: 2 });
});

test("sheets before the registered day, and closed sheets, are never counted", () => {
  const r = earlyRight({ sheets: [sheet("2026-12-15", 3, 0), sheet(day(0), 3, 0, false)] });
  assert.equal(r.mornings, 0);
  assert.equal(r.verdict, "WAITING");
});

test("a short record waits, whatever it shows", () => {
  const r = earlyRight({ sheets: Array.from({ length: 19 }, (_, i) => sheet(day(i), 3, 0)) });
  assert.equal(r.verdict, "WAITING");
});

test("a clear lead over 20 mornings is proven; a tie or a loss is not; the 21st morning is not read", () => {
  const mk = (a, b, n = 20) => earlyRight({ sheets: Array.from({ length: n }, (_, i) => sheet(day(i), a, b)) });
  assert.equal(mk(3, 0).verdict, "PROVEN");
  assert.equal(mk(1, 1).verdict, "NOT_PROVEN");
  assert.equal(mk(0, 3).verdict, "NOT_PROVEN");
  assert.equal(mk(3, 0, 25).mornings, 20);
});
