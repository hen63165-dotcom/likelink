// The hunter's daily start (supabase/ops/hunter_kick.sql; the owner, 5.12: "nothing stays hanging in the air,
// unconnected"). Until the hunter's workflow is on main it ran only when a commit was pushed to its branch; this
// starts the same look-only run once a day after Radar V2. These tests pin that it may start only the hunter, only
// after V2 succeeded and ended, at most twice a day, never touches either radar, and stands down once main runs it.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

const sql = readFileSync(new URL("../supabase/ops/hunter_kick.sql", import.meta.url), "utf8");
const kick = readFileSync(new URL("../supabase/ops/radar_kick.sql", import.meta.url), "utf8");
const wf = readFileSync(new URL("../.github/workflows/radar-v3.yml", import.meta.url), "utf8");
const mode = JSON.parse(readFileSync(new URL("../radar-v3/mode.json", import.meta.url), "utf8"));

test("it lives outside migrations, holds no secret and closes its log to visitors", () => {
  assert.equal(existsSync(new URL("../supabase/migrations/hunter_kick.sql", import.meta.url)), false);
  assert.match(sql, /vault\.decrypted_secrets where name = 'gh_actions_dispatch'/);
  assert.doesNotMatch(sql, /gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|eyJ[A-Za-z0-9_-]{20,}/);
  assert.match(sql, /return 'no_token'/);
  assert.doesNotMatch(sql, /create policy/i);
  assert.match(sql, /revoke all on table public\.ops_hunter_kick from public, anon, authenticated;/);
  assert.match(sql, /revoke all on function public\.ops_hunter_kick\(\) from public, anon, authenticated;/);
});

test("its only doors: three run lists and one start, of the hunter alone, never a cancel or either radar's start", () => {
  const urls = [...sql.matchAll(/base \|\| '([^']+)'/g)].map((m) => m[1]);
  assert.deepEqual([...new Set(urls)].sort(), [
    "/workflows/radar-v2.yml/runs?branch=main&per_page=20&created=%3E%3D",
    "/workflows/radar-v3.yml/dispatches",
    "/workflows/radar-v3.yml/runs?branch=main&per_page=1",
    "/workflows/radar-v3.yml/runs?per_page=50&created=%3E%3D",
  ]);
  assert.doesNotMatch(sql, /trend-radar\.yml|radar-v2\.yml\/dispatches|\/cancel|net\.http_delete|method := 'DELETE'/);
  assert.match(sql, /base constant text := 'https:\/\/api\.github\.com\/repos\/hen63165-dotcom\/likelink\/actions'/);
  // The hunter it starts is the look-only run: workflow_dispatch exists on it and nothing is stamped.
  assert.match(wf, /^\s*workflow_dispatch:/m);
  assert.equal(mode.seal, false);
});

test("only after V2 succeeded and ended, once a day (a second try two hours later only when the first did not succeed)", () => {
  assert.match(sql, /e->>'status' = 'completed' and e->>'conclusion' = 'success'/);
  assert.match(sql, /now\(\) - done_at > interval '10 minutes' and v2_busy = 0 and v3_ok = 0/);
  assert.match(sql, /starts < 2 and \(last_start is null or last_start < now\(\) - interval '2 hours'\)/);
  assert.match(sql, /\(e->>'status' <> 'completed' or e->>'conclusion' = 'success'\)/, "a running or successful hunter run counts");
  assert.match(sql, /cron\.schedule\('ops-hunter-kick', '\*\/15 6-22 \* \* \*', 'select public\.ops_hunter_kick\(\)'\)/);
});

test("it stands down for good once the hunter has run from main, and the morning kick is left as it was", () => {
  assert.match(sql, /if exists \(select 1 from ops_hunter_kick where kind = 'stand_down'\) then return 'stood_down'; end if;/);
  assert.match(sql, /\(onmain->>'total_count'\)::int > 0/);
  assert.doesNotMatch(kick, /radar-v3|hunter/i, "the morning kick never starts the hunter");
});
