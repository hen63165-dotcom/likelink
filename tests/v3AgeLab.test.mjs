// 🕰️ The age lab: the item number against the day the radar first saw a listing (a look back, totals only).
import test from "node:test";
import assert from "node:assert/strict";
import { ageRows, ageVerdict, spearman } from "../radar-v3/lib/ageLab.js";

test("rank correlation", () => {
  assert.equal(spearman([1, 2, 3, 4], [10, 20, 30, 40]), 1);
  assert.equal(spearman([1, 2, 3, 4], [40, 30, 20, 10]), -1);
});

test("numbers that grow with the first-seen day read as a listing clock; the warm-up days are left out", () => {
  const pool = {};
  const base = 1005009000000000n;
  for (let d = 0; d < 20; d++) for (let k = 0; k < 5; k++) {
    const id = String(base + BigInt(d * 10_000_000 + k * 1_000_000));
    pool[id] = { id, first: new Date(Date.UTC(2026, 10, 1 + d)).toISOString().slice(0, 10), orders: 3 };
  }
  const rows = ageRows(pool, {});
  assert.equal(rows.length, 17 * 5, "the first three days only seed the pool");
  const v = ageVerdict(rows);
  assert.ok(v.rho > 0.95);
  assert.equal(v.weeksRising, true);
  assert.ok(v.line.medianErrDays <= 1);
});
