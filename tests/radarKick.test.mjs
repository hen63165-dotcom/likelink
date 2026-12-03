// The morning run on time, once a day (the owner, 3.12: "the radar must keep its word — every run, every opening").
// GitHub's scheduler starts the frozen morning reading late or never (24.11–3.12: 14:28–17:22 UTC on most days,
// 1.12's slot 18.6 hours late, 2.12's never), so two nets start it: the database's clock (supabase/ops/radar_kick.sql,
// pg_cron every 5 minutes with the owner's token in Vault) and the watchdog on GitHub's own clock. Neither changes
// the radar's code, rules, dates or inputs. These tests pin what each may do.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";

const kick = readFileSync(new URL("../supabase/ops/radar_kick.sql", import.meta.url), "utf8");
const watchdog = readFileSync(new URL("../.github/workflows/radar-watchdog.yml", import.meta.url), "utf8");
const radar = readFileSync(new URL("../src/components/discover/radar.jsx", import.meta.url), "utf8");

test("the kick lives outside supabase/migrations (never applied by a push) and holds no secret", () => {
  assert.equal(existsSync(new URL("../supabase/migrations/radar_kick.sql", import.meta.url)), false);
  assert.match(kick, /vault\.decrypted_secrets where name = 'gh_actions_dispatch'/);
  assert.doesNotMatch(kick, /gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}/);
  assert.match(kick, /return 'no_token'/, "without the token it asks nothing");
});

test("the kick calls only its fixed GitHub doors: two run lists, two starts with no inputs, and a cancel", () => {
  const urls = [...kick.matchAll(/base \|\| '([^']+)'/g)].map((m) => m[1]);
  assert.deepEqual([...new Set(urls)].sort(), [
    "/runs/",
    "/workflows/radar-v2.yml/dispatches",
    "/workflows/radar-v2.yml/runs?branch=main&per_page=20&created=%3E%3D",
    "/workflows/trend-radar.yml/dispatches",
    "/workflows/trend-radar.yml/runs?branch=main&per_page=50&created=%3E%3D",
  ]);
  assert.match(kick, /base constant text := 'https:\/\/api\.github\.com\/repos\/hen63165-dotcom\/likelink\/actions'/);
  for (const m of kick.matchAll(/dispatches', body := '([^']+)'/g)) assert.equal(m[1], '{"ref":"main"}', "a start names main and nothing else");
  const code = kick.split("\n").filter((l) => !/^\s*--/.test(l)).join("\n");
  assert.doesNotMatch(code, /rerun|\/logs|http_delete|inputs/i);
});

test("the kick cancels only a later duplicate: GitHub's own scheduled run or one it started, never a hand-started run", () => {
  const loop = kick.slice(kick.indexOf("for r in"), kick.indexOf("end loop"));
  assert.match(loop, /e->>'event' = 'schedule'/);
  assert.match(loop, /e->>'event' = 'workflow_dispatch' and exists \(\s*select 1 from ops_radar_kick k where k\.kind = 'start_v1'/);
  assert.match(loop, /\(e->>'created_at'\)::timestamptz >= first_at/);
  assert.match(loop, /e->>'status' in \('queued', 'in_progress', 'waiting', 'pending', 'requested'\)/);
  assert.match(kick, /e->>'status' <> 'completed' or e->>'conclusion' = 'success'/, "the kept reading runs or succeeded");
});

test("the kick starts the reading at most twice a day, 40 minutes apart, between 05:50 and 23:30 UTC, and only on a read answer", () => {
  assert.match(kick, /alive = 0 and mins between 350 and 1410 and starts < 2 and \(last_start is null or last_start < now\(\) - interval '40 minutes'\)/);
  assert.match(kick, /if coalesce\(jsonb_typeof\(v1->'workflow_runs'\), ''\) <> 'array' then v1 := null; end if;/);
  assert.match(kick, /at > now\(\) - interval '12 minutes' and detail->>'day' = today/);
  assert.match(kick, /cron\.schedule\('ops-radar-kick', '\*\/5 5-23 \* \* \*', 'select public\.ops_radar_kick\(\)'\)/);
});

test("the kick's log and function are closed to the site's visitors", () => {
  assert.match(kick, /alter table public\.ops_radar_kick enable row level security;/);
  assert.match(kick, /revoke all on table public\.ops_radar_kick from public, anon, authenticated;/);
  assert.match(kick, /revoke all on function public\.ops_radar_kick\(\) from public, anon, authenticated;/);
  assert.doesNotMatch(kick, /create policy/i);
});

test("the watchdog counts every trigger, acts from 06:30 UTC and starts only the morning reading on main, with no inputs", () => {
  assert.match(watchdog, /permissions:\n  actions: write\n  contents: read\n/);
  assert.doesNotMatch(watchdog, /secrets\./, "only GitHub's own token");
  assert.doesNotMatch(watchdog, /select\(\.event ==/, "a push or hand run of the day counts too");
  assert.match(watchdog, /if \[ "\$hm" -lt 630 \]/);
  const starts = [...watchdog.matchAll(/gh workflow run (\S+) (.*)/g)].map((m) => [m[1], m[2].trim()]);
  assert.deepEqual(starts, [["trend-radar.yml", '--ref main -R "$REPO"']]);
  assert.match(watchdog, /DRY: \$\{\{ github\.event_name != 'schedule' && \(github\.event_name != 'workflow_dispatch' \|\| inputs\.dry_run\) \}\}/);
  assert.ok((watchdog.match(/- cron: /g) || []).length >= 5, "several slots: GitHub drops most of them");
});

test("an envelope past its opening hour names the reading, never 'this morning'", () => {
  assert.doesNotMatch(radar, /נפתחת הבוקר|Opens this morning/);
  assert.match(radar, /o\.late \? L\("נפתחת עם הקריאה הבאה של הרדאר", "Opens with the radar's next reading"\) : o\.today \? L\("נפתחת עם הקריאה של היום", "Opens with today's reading"\)/);
});
