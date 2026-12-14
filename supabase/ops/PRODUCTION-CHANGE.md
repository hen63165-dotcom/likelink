# The production database change waiting for the owner's yes (prepared 14.12.2026)

Nothing in this file has been applied. It is what would be applied, and how to go back.

## What runs today (read from the database, read only, 14.12 19:05 UTC)

- `public.ops_mirror_tick()`: md5 of its body `5470de72e1916ec99666fe4a0ab0ad19`, 3,490 characters, security definer,
  `search_path=public, pg_temp`. Equal to `supabase/ops/mirror.sql` (a test pins it).
- cron job `ops-mirror`: `35 * * * *`, `select public.ops_mirror_tick()`, active. Last 24 hours: 24 runs, 24 succeeded.
- Copies in the last 3 days: 18, all good; calls without a copy: 0. The bucket holds 15 copy folders
  (each a manifest and its parts).

## The exact difference

| object | today | after |
| --- | --- | --- |
| `ops_mirror_tick()` and its cron job | as above | **unchanged** |
| `ops_mirror_report()` | absent | new: reads the copy job's log, GitHub's answers it already asked for, `storage.objects` of the bucket and the scheduler's run record; writes ONE row, kv `ops:mirror:status` |
| cron job `ops-mirror-report` | absent | new: `50 * * * *` |
| table `ops_hunter_recover`, function `ops_hunter_recover()` | absent | new: log table (RLS on, closed to anon/authenticated) and the function in `supabase/ops/hunter_recover.sql` |
| cron job `ops-hunter-recover` | absent | new: `10,40 9-19 * * *` |

## Writes and deletes

- `ops_mirror_report()`, one run and every hour: one upsert of kv `ops:mirror:status`. No delete. No call out.
- `ops_hunter_recover()`, every tick: three GET requests to GitHub's API (run lists), one insert into its own log;
  at most two POSTs a day that start `radar-v3.yml` on main with `pass=recovery`. Deletes: only its own log rows
  (`ask` rows older than 2 days, any row older than 60 days). It touches no other table.
- Neither changes a key, a permission, an existing schedule, the bucket, or anything of a radar.

## Proof gathered before asking

- `node supabase/ops/check/sql-check.mjs` on a local Postgres 16: every case passes, among them: the report fails
  (its table gone) and the copy job still makes its calls; the copy job stops and the report says NOT_READ, never
  complete; 10 expected / 8 copied / 2 never started / 0 failed reads INCOMPLETE.
- Full restore drill on main, run 49365189020: 6 of 6 files from the second home, equal to the source, opened.

## The way back (no data lost)

```sql
select cron.unschedule(jobid) from cron.job where jobname in ('ops-mirror-report', 'ops-hunter-recover');
drop function if exists public.ops_mirror_report();
drop function if exists public.ops_hunter_recover();
-- the log table ops_hunter_recover and the row kv 'ops:mirror:status' may stay; nothing reads them then
```

The copy job needs no way back: it is not touched.

## Not proven until it runs in production

- The report on the real database (its reads of `storage.objects` and `cron.job_run_details` there).
- The hunter's automatic recovery: needs the function applied and a morning that is incomplete.
