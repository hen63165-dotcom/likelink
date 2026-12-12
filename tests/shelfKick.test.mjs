// The trend shelf's morning start (supabase/ops/shelf_kick.sql; the owner, 12.12: "do it, verify, check, merge and
// connect"). GitHub's scheduler started the shelf at night (22:35, 23:24, 22:06 UTC on 10–12.12) instead of 06:13.
// These tests pin that the database may start only the shelf, only after the radar, Radar V2 and the hunter ended
// (they share one store account), at most twice a day, never on Saturday, and never touches a radar.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

const sql = readFileSync(new URL("../supabase/ops/shelf_kick.sql", import.meta.url), "utf8");
const wf = readFileSync(new URL("../.github/workflows/trend-shelf.yml", import.meta.url), "utf8");

test("it lives outside migrations, holds no secret and closes its log to visitors", () => {
  assert.equal(existsSync(new URL("../supabase/migrations/shelf_kick.sql", import.meta.url)), false);
  assert.match(sql, /vault\.decrypted_secrets where name = 'gh_actions_dispatch'/);
  assert.doesNotMatch(sql, /gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|eyJ[A-Za-z0-9_-]{20,}/);
  assert.match(sql, /return 'no_token'/);
  assert.doesNotMatch(sql, /create policy/i);
  assert.match(sql, /revoke all on table public\.ops_shelf_kick from public, anon, authenticated;/);
  assert.match(sql, /revoke all on function public\.ops_shelf_kick\(\) from public, anon, authenticated;/);
});

test("its only doors: four run lists and one start, of the shelf alone, never a cancel or a radar's start", () => {
  const urls = [...sql.matchAll(/base \|\| '([^']+)'/g)].map((m) => m[1]);
  assert.deepEqual([...new Set(urls)].sort(), [
    "/workflows/radar-v2.yml/runs?branch=main&per_page=20&created=%3E%3D",
    "/workflows/radar-v3.yml/runs?branch=main&per_page=20&created=%3E%3D",
    "/workflows/trend-radar.yml/runs?branch=main&per_page=20&created=%3E%3D",
    "/workflows/trend-shelf.yml/dispatches",
    "/workflows/trend-shelf.yml/runs?branch=main&per_page=20&created=%3E%3D",
  ]);
  assert.doesNotMatch(sql, /trend-radar\.yml\/dispatches|radar-v2\.yml\/dispatches|radar-v3\.yml\/dispatches|\/cancel|net\.http_delete|method := 'DELETE'/);
  assert.match(sql, /body := jsonb_build_object\('ref', 'main'\)/);
  assert.match(wf, /^\s*workflow_dispatch:/m);
  assert.match(wf, /cron: "13 6 \* \* \*"/, "GitHub's own schedule stays as the fallback");
});

test("only after the radar, Radar V2 and the hunter ended; a shelf run of the day that runs or succeeded holds it", () => {
  assert.match(sql, /v1_ok > 0 and v2_ok > 0 and busy = 0 and shelf_ok = 0/);
  assert.match(sql, /\(v1->'workflow_runs'\) \|\| \(v2->'workflow_runs'\) \|\| \(v3->'workflow_runs'\)\) e where e->>'status' <> 'completed'/);
  assert.match(sql, /done_at is not null and now\(\) - done_at > interval '10 minutes'/);
  assert.match(sql, /extract\(hour from now\(\) at time zone 'utc'\) >= 9/, "a failed hunter never holds the shelf past 09:00");
  assert.match(sql, /where e->>'status' <> 'completed' or e->>'conclusion' = 'success';/);
  assert.match(sql, /starts < 2 and \(last_start is null or last_start < now\(\) - interval '2 hours'\)/);
});

test("never on Saturday (Israel), mornings only", () => {
  assert.match(sql, /extract\(isodow from now\(\) at time zone 'Asia\/Jerusalem'\) = 6 then return 'saturday'/);
  assert.match(sql, /cron\.schedule\('ops-shelf-kick', '\*\/15 6-12 \* \* \*', 'select public\.ops_shelf_kick\(\)'\)/);
});
