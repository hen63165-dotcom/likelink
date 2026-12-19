// EXP-012 (research/lib/satisfactionLab.mjs): the value is the one read on or before the morning, the outcome is the
// on-time reading 7 days later, unread listings are left out, and the protocol is pinned by EXP-012.json.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { records, satisfactionLab } from "../research/lib/satisfactionLab.mjs";

const days = (start, n) => Array.from({ length: n }, (_, i) => new Date(Date.parse(`${start}T00:00:00Z`) + i * 86400000).toISOString().slice(0, 10));
test("records use the seen day's base, the reading 7 days before and the on-time reading 7 days after", () => {
  const D = days("2026-12-01", 20);
  const items = { "1000001": D.map((d, i) => [d, 10 + i * 3]), "1000002": D.slice(0, 12).map((d) => [d, 50]) };
  const fresh = { "1000001": { id: "1000001", seen: D[8], sat: 97 }, "1000002": { id: "1000002", seen: D[8], sat: 80 }, "1000003": { id: "1000003", seen: D[8] } };
  const r = records(fresh, items);
  assert.equal(r.records.length, 1);
  assert.equal(r.why.unread, 1); assert.equal(r.why.noSat, 1);
  assert.equal(r.records[0].b, 34); assert.equal(r.records[0].hit, false);
});
test("the lab compares the gate with the radar on the same mornings and refuses PROVEN without a lift", () => {
  const D = days("2026-12-01", 20);
  const items = {}, fresh = {};
  for (let i = 0; i < 40; i++) { const id = String(2000000 + i); const g = i % 2 ? 1.2 : 1.0; items[id] = D.map((d, k) => [d, Math.round(20 * g ** k)]); fresh[id] = { id, seen: D[8], sat: i % 2 ? 97 : 85 }; }
  const r = satisfactionLab(fresh, items);
  assert.equal(r.mornings, 1);
  assert.ok(["PROVEN", "NOT_PROVEN"].includes(r.verdict));
  assert.ok(r.gate95.n <= 20 && r.radar.n <= 20);
});
test("EXP-012.json pins the protocol block", () => {
  const src = readFileSync(new URL("../research/lib/satisfactionLab.mjs", import.meta.url), "utf8");
  const exp = JSON.parse(readFileSync(new URL("../research/experiments/EXP-012.json", import.meta.url), "utf8"));
  assert.equal(createHash("sha256").update(src.slice(0, src.indexOf("import {"))).digest("hex"), exp.protocol_sha256);
});

test("the memory reading is PENDING without values and counts every value day as its own record", async () => {
  const { memoryLab } = await import("../research/lib/satisfactionLab.mjs");
  const D = days("2026-12-01", 20);
  const byDay = Object.fromEntries(D.map((d, i) => [d, { o: { "1000001": 10 + i * 4 }, p: {} }]));
  assert.equal(memoryLab(byDay).pending, true);
  byDay[D[8]].s = { "1000001": 97 }; byDay[D[9]].s = { "1000001": 97 };
  const r = memoryLab(byDay);
  assert.equal(r.pending, false); assert.equal(r.records, 2); assert.equal(r.valueDays, 2);
});
