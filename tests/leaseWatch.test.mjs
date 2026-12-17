// The store lease's second keeper (supabase/ops/lease_watch.sql, 16.12): when the hunter's or the shelf's runner
// cannot take the lease, the database holds it for them while GitHub reports their run in progress. It may only
// extend a lease, never clear one, and it starts or stops nothing.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { leaseUntil } from "../api/_utils/keysHandler.mjs";

const sql = readFileSync(new URL("../supabase/ops/lease_watch.sql", import.meta.url), "utf8");

test("it reads only runs in progress on main, for the two holders the keys doors know", () => {
  assert.match(sql, /radar-v3\.yml\/runs\?status=in_progress&branch=main/);
  assert.match(sql, /trend-shelf\.yml\/runs\?status=in_progress&branch=main/);
  assert.match(sql, /array\['hunter', 'shelf'\]/);
  assert.doesNotMatch(sql, /dispatches|\/cancel|method := 'POST'|http_post/, "it never starts or cancels a run");
});

test("it only extends: an existing later end is kept; the server-only log has no policy", () => {
  assert.match(sql, /kept is null or kept::timestamptz < until_at/);
  assert.doesNotMatch(sql, /'null'::jsonb|- 'hunter'|#- /, "it never clears a holder");
  assert.match(sql, /revoke all on table public\.ops_lease_watch from public, anon, authenticated/);
});

test("the end it writes is read by the keys doors as a lease", () => {
  const now = Date.parse("2026-12-17T07:00:00Z");
  const row = { holders: { hunter: "2026-12-17T07:15:00.000Z" } };
  assert.equal(leaseUntil(row, now), "2026-12-17T07:15:00.000Z");
});
