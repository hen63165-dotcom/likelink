// 🏹⏱️ The hunter's recovery start from the database (supabase/ops/hunter_recover.sql). GitHub's schedule fired
// neither planned recovery pass on 14.12, so the database starts one. The decisions themselves are played on a real
// Postgres by supabase/ops/check/sql-check.mjs; this pins the rules in the text.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const sql = readFileSync(new URL("../supabase/ops/hunter_recover.sql", import.meta.url), "utf8");
const fn = /function public\.ops_hunter_recover\(\)[\s\S]*?as \$\$([\s\S]*?)\$\$;/.exec(sql)[1];
const wf = readFileSync(new URL("../.github/workflows/radar-v3.yml", import.meta.url), "utf8");

test("it starts only the hunter's own recovery pass on main, and nothing else", () => {
  assert.deepEqual([...fn.matchAll(/net\.http_post\(url := base \|\| '([^']+)'/g)].map((m) => m[1]), ["/workflows/radar-v3.yml/dispatches"]);
  assert.match(fn, /jsonb_build_object\('ref', 'main', 'inputs', jsonb_build_object\('pass', 'recovery'\)\)/);
  assert.doesNotMatch(fn, /cancel|trend-radar\.yml\/dispatches|radar-v2\.yml\/dispatches|\/rerun/);
  assert.match(wf, /workflow_dispatch:\n    inputs:[\s\S]*?\n      pass:/);
});

test("every condition is in the rule: V2 done an hour ago, nothing running, the report awaited, not complete, two a day", () => {
  for (const re of [/now\(\) - v2_done > interval '60 minutes'/, /busy = 0/, /now\(\) - hunter_last > interval '15 minutes'/, /not reported_complete/, /starts < 2/, /last_start < now\(\) - interval '2 hours'/]) assert.match(fn, re);
  // Complete is the hunter's own definition (run.mjs businessOf): the sheet written and no world reading due.
  assert.match(fn, /\(st->>'sheet'\)::boolean is true\s+and coalesce\(\(st->>'worldDue'\)::int, 1\) = 0 and coalesce\(\(st->>'birthsDue'\)::int, 1\) = 0/);
  assert.match(readFileSync(new URL("../scripts/radar-v3/run.mjs", import.meta.url), "utf8"), /complete: !net \|\| \(sheet && worldDueN === 0 && birthsDue === 0\)/);
  // Unreadable answers never start anything.
  assert.match(fn, /if radar is not null and v2 is not null and v3 is not null then/);
});

test("the log is closed to visitors, the job runs twice an hour by day, and the back-out loses no data", () => {
  assert.match(sql, /alter table public\.ops_hunter_recover enable row level security;/);
  assert.match(sql, /revoke all on table public\.ops_hunter_recover from public, anon, authenticated;/);
  assert.match(sql, /cron\.schedule\('ops-hunter-recover', '10,40 9-19 \* \* \*'/);
  assert.match(sql, /Back out, with no data lost:[\s\S]*cron\.unschedule[\s\S]*drop function if exists public\.ops_hunter_recover\(\)/);
  assert.doesNotMatch(sql, /drop table/);
});
