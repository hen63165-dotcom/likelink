-- 🪞📋 The second home's report, apart from the copy job (operations, outside the frozen radars; applied through the
-- MCP, never in supabase/migrations/). The owner, 14.12: "separate the control view's report from the backup; a
-- failed report must never be able to cancel a backup", over an outside audit's case: ten files expected, eight
-- arrived, two never started, zero failed copies, and a fresh report.
--
-- ops_mirror_tick() (supabase/ops/mirror.sql) is NOT changed by this file: it stays the function that runs since
-- 14.12 13:25 UTC (a test pins its text). This adds one more function and one more cron job that only READ the
-- copy job's own log and GitHub's listings it asked for, and write one summary row for the owner's control view:
--   every hour at :50 (15 minutes after the copy job), ops_mirror_report():
--   1. takes the copy job's newest question to GitHub (its 'ask' row) and reads each release's answer AS IT IS:
--      OK, NO_RESPONSE (the answer is not there), TIMED_OUT, HTTP_ERROR with its status, BAD_BODY, ERROR, or
--      NOT_ASKED. A listing that did not answer is never read as "no files";
--   2. for EVERY file the listings promise (no limit), by its SHA-256: the copy that holds it (or the failed one),
--      and the call made for it;
--   3. what the second home holds (the newest good copy of every file) AS THE BUCKET ITSELF SHOWS IT NOW (the
--      objects and bytes under each copy's folder, not the log alone), the read-back drills, the day's failures,
--      and the copy job's own runs as the scheduler recorded them;
--   4. writes it to the site's key store as 'ops:mirror:status' (server-only: on no browser allowlist).
-- The judgement (complete, missing, on its way) is made by supabase/ops/mirror/health.js from these facts.
-- It copies nothing, calls no function, asks GitHub nothing and deletes nothing.
--
-- Back out, with no data lost:
--   select cron.unschedule(jobid) from cron.job where jobname = 'ops-mirror-report';
--   drop function if exists public.ops_mirror_report();
--   (the summary row 'ops:mirror:status' may stay; the control view then says the report is stale)

create or replace function public.ops_mirror_report() returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  -- The same list as ops_mirror_tick() and core.js MIRROR.files (a test keeps the three equal).
  listed constant jsonb := '{"radar": "^state\\.enc$", "radar-v2": "^state-v2\\.enc$", "radar-v3": "^(hunter|decisions)\\.enc$", "product-memory": "^(index|\\d{4}-(0[1-9]|1[0-2]))\\.enc$"}'::jsonb;
  ask_at timestamptz;
  ask jsonb;
  t text;
  r record;
  st text;
  code int;
  assets jsonb;
  body jsonb;
  listings jsonb := '[]'::jsonb;
  total int := 0;
  tick jsonb;
begin
  -- The copy job's own runs, as the scheduler recorded them (a job that stopped, or runs that fail, is seen here
  -- even when its log table is quiet). Unreadable is null, never "fine".
  begin
    select jsonb_build_object('last', max(d.start_time), 'lastStatus', (array_agg(d.status order by d.start_time desc))[1],
                              'runs24h', count(*), 'failed24h', count(*) filter (where d.status <> 'succeeded'))
      into tick from cron.job_run_details d join cron.job j on j.jobid = d.jobid
      where j.jobname = 'ops-mirror' and d.start_time > now() - interval '24 hours';
  exception when others then tick := null;
  end;
  select at, detail into ask_at, ask from public.ops_mirror
    where step = 'ask' and at < now() - interval '2 minutes' order by at desc limit 1;
  for t in select k from jsonb_object_keys(listed) k order by k loop
    st := 'NOT_ASKED'; code := null; assets := '[]'::jsonb;
    if ask is not null and (ask->'reqs') ? t then
      begin
        select status_code, timed_out, content into r from net._http_response where id = (ask->'reqs'->>t)::bigint;
        if not found then st := 'NO_RESPONSE';
        elsif r.timed_out is true then st := 'TIMED_OUT';
        elsif r.status_code is null then st := 'ERROR';
        elsif r.status_code <> 200 then st := 'HTTP_ERROR'; code := r.status_code;
        else
          body := r.content::jsonb;
          if jsonb_typeof(body->'assets') is distinct from 'array' then st := 'BAD_BODY';
          else
            select coalesce(jsonb_agg(jsonb_build_object(
                'name', e->>'name', 'digest', e->>'digest', 'size', (e->>'size')::bigint, 'updated', e->>'updated_at',
                'copy', (select jsonb_build_object('ok', c.ok is true, 'at', c.at, 'path', c.path, 'parts', c.parts,
                                  -- Not the log alone: what the bucket itself holds under that copy's folder, now.
                                  'stored', case when c.ok is true and c.path is not null then
                                    (select jsonb_build_object('objects', count(*), 'bytes', coalesce(sum((o.metadata->>'size')::bigint), 0),
                                                               'manifest', coalesce(bool_or(o.name = c.path || '/manifest.json'), false))
                                       from storage.objects o where o.bucket_id = 'ops-mirror' and o.name like c.path || '/%') end)
                           from public.ops_mirror c
                           where c.step = 'copy' and c.tag = t and c.name = e->>'name' and c.digest = e->>'digest'
                           order by (c.ok is true) desc, c.at desc limit 1),
                'call', (select jsonb_build_object('at', max(c.at), 'n', count(*)) from public.ops_mirror c
                           where c.step = 'call' and c.tag = t and c.name = e->>'name' and c.digest = e->>'digest'
                           having count(*) > 0)
              ) order by e->>'name'), '[]'::jsonb)
              into assets from jsonb_array_elements(body->'assets') e where e->>'name' ~ (listed->>t);
            st := 'OK';
          end if;
        end if;
      exception when others then st := 'BAD_BODY'; assets := '[]'::jsonb;
      end;
    end if;
    total := total + jsonb_array_length(assets);
    listings := listings || jsonb_build_object('tag', t, 'state', st, 'status', code, 'assets', assets);
  end loop;

  insert into public.kv (key, value) values ('ops:mirror:status', jsonb_build_object(
    'v', 2,
    'at', now(),
    'askedAt', ask_at,
    'listings', listings,
    'have', coalesce((select jsonb_agg(jsonb_build_object('tag', x.tag, 'name', x.name, 'digest', x.digest, 'at', x.at, 'size', x.size, 'parts', x.parts,
                        'stored', (select jsonb_build_object('objects', count(*), 'bytes', coalesce(sum((o.metadata->>'size')::bigint), 0))
                                     from storage.objects o where o.bucket_id = 'ops-mirror' and x.path is not null and o.name like x.path || '/%')) order by x.tag, x.name)
                      from (select distinct on (tag, name) tag, name, digest, at, size, path, parts from public.ops_mirror where step = 'copy' and ok order by tag, name, at desc) x), '[]'::jsonb),
    'tick', tick,
    'drills', coalesce((select jsonb_agg(jsonb_build_object('tag', x.tag, 'name', x.name, 'digest', x.digest, 'ok', x.ok is true, 'at', x.at) order by x.tag, x.name)
                        from (select distinct on (tag, name) tag, name, digest, ok, at from public.ops_mirror where step = 'drill' order by tag, name, at desc) x), '[]'::jsonb),
    'failed24h', (select count(*) from public.ops_mirror where step = 'copy' and ok is false and at > now() - interval '24 hours')
  )::text)
  on conflict (key) do update set value = excluded.value, updated_at = now();
  return total || ' expected file(s)';
end;
$$;
revoke all on function public.ops_mirror_report() from public, anon, authenticated;

select cron.unschedule(jobid) from cron.job where jobname = 'ops-mirror-report';
select cron.schedule('ops-mirror-report', '50 * * * *', 'select public.ops_mirror_report()');
