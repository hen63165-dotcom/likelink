// The site's hourly beat, on time (supabase/ops/dispatch_kick.sql; the owner, 5.12: "no delays, everything working
// smoothly"). GitHub's scheduler fired the hourly cloud dispatcher 1–3 times a day, so every job of the light cron was
// late. These tests pin that the kick starts only that dispatcher, only on main, at most once in 55 minutes and only
// when no beat started in that time, never a radar or a cancel, and keeps no secret and no visitor door.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

const sql = readFileSync(new URL("../supabase/ops/dispatch_kick.sql", import.meta.url), "utf8");
const wf = readFileSync(new URL("../.github/workflows/cloud-dispatcher.yml", import.meta.url), "utf8");

test("it lives outside migrations, holds no secret and closes its log to visitors", () => {
  assert.equal(existsSync(new URL("../supabase/migrations/dispatch_kick.sql", import.meta.url)), false);
  assert.match(sql, /vault\.decrypted_secrets where name = 'gh_actions_dispatch'/);
  assert.doesNotMatch(sql, /gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|eyJ[A-Za-z0-9_-]{20,}/);
  assert.match(sql, /return 'no_token'/);
  assert.doesNotMatch(sql, /create policy/i);
  assert.match(sql, /revoke all on table public\.ops_dispatch_kick from public, anon, authenticated;/);
  assert.match(sql, /revoke all on function public\.ops_dispatch_kick\(\) from public, anon, authenticated;/);
});

test("its only doors: the dispatcher's newest run on main and one start of the dispatcher, never a radar or a cancel", () => {
  const urls = [...sql.matchAll(/base \|\| '([^']+)'/g)].map((m) => m[1]);
  assert.deepEqual([...new Set(urls)].sort(), [
    "/workflows/cloud-dispatcher.yml/dispatches",
    "/workflows/cloud-dispatcher.yml/runs?branch=main&per_page=1",
  ]);
  assert.doesNotMatch(sql, /trend-radar\.yml|radar-v2\.yml|radar-v3\.yml|\/cancel|net\.http_delete|method := 'DELETE'/);
  assert.match(sql, /body := '\{"ref":"main"\}'::jsonb/);
  assert.match(sql, /base constant text := 'https:\/\/api\.github\.com\/repos\/hen63165-dotcom\/likelink\/actions'/);
  // The run it starts is the one GitHub's schedule starts: the workflow takes a dispatch and calls the light cron.
  assert.match(wf, /^\s*workflow_dispatch:/m);
  assert.match(wf, /api\/autopilot\?cron=light/);
});

test("at most one beat an hour: only when the newest run and its own last start are both older than 55 minutes", () => {
  assert.match(sql, /now\(\) - newest > interval '55 minutes'/);
  assert.match(sql, /now\(\) - last_start > interval '55 minutes'/);
  // An unread answer starts nothing.
  assert.match(sql, /if runs is not null then/);
  assert.match(sql, /select cron\.schedule\('ops-dispatch-kick', '\*\/15 \* \* \* \*', 'select public\.ops_dispatch_kick\(\)'\);/);
});
