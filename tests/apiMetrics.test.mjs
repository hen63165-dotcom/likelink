import { test } from "node:test";
import assert from "node:assert/strict";
import { apiMetrics, lastDays } from "../src/lib/growth/apiMetrics.js";

const NOW = Date.parse("2026-12-16T12:00:00Z");

test("API metrics: counts only, a failed read is null, the trial key left out, repeat use by creation day", () => {
  const keys = {
    h1: { id: "fk_a", anon: true, createdAt: "2026-12-14T10:00:00Z" },
    h2: { id: "fk_b", anon: true, createdAt: "2026-12-16T09:00:00Z" },
    h3: { id: "fk_c", userId: "u1", createdAt: "2026-12-01T09:00:00Z", revokedAt: "2026-12-10T00:00:00Z" },
    h4: { id: "fk_mcp_trial", anon: true, trial: true, createdAt: "2026-12-16T00:00:00Z" },
  };
  const usage = { day: "2026-12-16", total: 4, keys: { fk_a: 3, fk_b: 1, fk_mcp_trial: 9 } };
  const rows = { "keys:instant:2026-12-16": { abc: 2, _all: 2 }, "mcp:trial:2026-12-16": { x: 3, y: 1, _all: 4 }, "mcp:usage:2026-12-15": null };
  const m = apiMetrics({ keys, usage, rows, now: NOW });
  assert.equal(m.keys.live, 2);
  assert.equal(m.keys.revoked, 1);
  assert.equal(m.keys.used_today, 2);
  assert.equal(m.keys.used_today_created_earlier, 1);
  assert.equal(m.keys.checks_today, 4, "the trial key's 9 are not counted");
  assert.equal(m.days[0].instant_keys_issued, 2);
  assert.equal(m.days[0].mcp_trial_calls, 4);
  assert.equal(m.days[0].mcp_trial_addresses, 2);
  assert.equal(m.days[1].mcp_keyed_calls, null, "a failed read is null, never zero");
  assert.equal(m.days[2].mcp_keyed_calls, 0, "a row never written is zero");
  assert.doesNotMatch(JSON.stringify(m), /abc|"x"|fk_a|h1/, "no key id, hash or address bucket leaves");
  assert.equal(apiMetrics({ keys: null }).keys, null);
  assert.equal(lastDays(NOW, 7).length, 7);
});

test("API metrics: the instant-key store's room and how long it lasts at the last week's pace", () => {
  const keys = Object.fromEntries(Array.from({ length: 50 }, (_, i) => [`h${i}`, { id: `fk_${i}`, anon: true, createdAt: "2026-12-10T00:00:00Z" }]));
  const rows = { "keys:instant:2026-12-16": { _all: 10 }, "keys:instant:2026-12-15": { _all: 4 } };
  const m = apiMetrics({ keys, rows, now: NOW, capacityMax: 100 });
  assert.equal(m.capacity.instant_keys_stored, 50);
  assert.equal(m.capacity.left, 50);
  assert.equal(m.capacity.per_day_last_7, 2, "14 keys over 7 read days");
  assert.equal(m.capacity.days_left_at_that_pace, 25);
});
