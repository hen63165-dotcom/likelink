-- 🏹⏱️ The hunter's recovery start, from the database (operations, outside every radar; applied through the MCP,
-- never in supabase/migrations/). The owner, 14.12: "check that the hunter can recover by itself even when the
-- planned schedule did not fire; never show a manual run as proof of automation".
--
-- Why: radar-v3.yml has two planned recovery passes (10:23 and 14:23 UTC, GitHub's schedule). GitHub fired neither
-- on 14.12 (scheduled runs of that workflow: 0), and on 10–13.12 the morning's hunt ended with no race sheet. The
-- other morning jobs already start from here for the same reason (radar_kick.sql, shelf_kick.sql).
--
-- What it does, at :10 and :40 from 09:00 to 19:59 UTC, with the owner's GitHub token already in Vault
-- ('gh_actions_dispatch'):
--   1. reads the answers it asked for on its previous tick (today only): today's runs of "Trend radar",
--      "Radar V2 (shadow)" and the hunter;
--   2. reads the hunter's own last report to the site (kv 'ops:hunter:status': its day, whether the race sheet is
--      written, and the world readings still due);
--   3. starts radar-v3.yml on main with the input pass=recovery only when ALL hold: Radar V2 succeeded today and
--      ended more than an hour ago; nothing of the radar, V2 or the hunter is running or queued; the hunter's last
--      run ended more than 15 minutes ago; the hunter has NOT reported today's result as complete; at most two
--      starts a day, two hours apart;
--   4. asks GitHub again.
-- The run it starts is the workflow's own recovery pass: it first asks scripts/radar-v3/recover.mjs, on the runner,
-- whether today's result is really incomplete, and does nothing otherwise (fail closed). So a missing or late
-- report costs one short check, never a second hunt. It never starts, stops or cancels a radar, changes no rule,
-- candidate or sheet, and a sealed sheet is never rewritten (the hunter's own rule).
--
-- Back out, with no data lost:
--   select cron.unschedule(jobid) from cron.job where jobname = 'ops-hunter-recover';
--   drop function if exists public.ops_hunter_recover();   -- the log table may stay

create table if not exists public.ops_hunter_recover (
  id bigserial primary key,
  at timestamptz not null default now(),
  kind text not null check (kind in ('ask', 'start', 'no_token')),
  detail jsonb not null default '{}'::jsonb
);
alter table public.ops_hunter_recover enable row level security;
revoke all on table public.ops_hunter_recover from public, anon, authenticated;
revoke all on sequence public.ops_hunter_recover_id_seq from public, anon, authenticated;
create index if not exists ops_hunter_recover_kind_at on public.ops_hunter_recover (kind, at desc);

create or replace function public.ops_hunter_recover() returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  base constant text := 'https://api.github.com/repos/hen63165-dotcom/likelink/actions';
  tok text;
  today text := to_char(now() at time zone 'utc', 'YYYY-MM-DD');
  today_il text := to_char(now() at time zone 'Asia/Jerusalem', 'YYYY-MM-DD');
  hdr jsonb;
  prev jsonb;
  radar jsonb;
  v2 jsonb;
  v3 jsonb;
  st jsonb;
  v2_done timestamptz;
  busy int;
  hunter_last timestamptz;
  reported_complete boolean := false;
  starts int;
  last_start timestamptz;
  why text;
  req bigint;
  act text := 'ok';
begin
  select decrypted_secret into tok from vault.decrypted_secrets where name = 'gh_actions_dispatch' order by created_at desc limit 1;
  if tok is null or length(tok) < 20 then
    if not exists (select 1 from ops_hunter_recover where kind = 'no_token' and at > now() - interval '1 day') then
      insert into ops_hunter_recover (kind) values ('no_token');
    end if;
    return 'no_token';
  end if;
  hdr := jsonb_build_object('Authorization', 'Bearer ' || tok, 'Accept', 'application/vnd.github+json',
                            'X-GitHub-Api-Version', '2022-11-28', 'User-Agent', 'likelink-hunter-recover',
                            'Content-Type', 'application/json');

  -- 1. The previous tick's answers, for today only. An unreadable answer means no start (fail closed).
  select detail into prev from ops_hunter_recover
    where kind = 'ask' and at > now() - interval '45 minutes' and detail->>'day' = today order by at desc limit 1;
  if prev is not null then
    begin
      select content::jsonb into radar from net._http_response where id = (prev->>'radar')::bigint and status_code = 200;
      select content::jsonb into v2 from net._http_response where id = (prev->>'v2')::bigint and status_code = 200;
      select content::jsonb into v3 from net._http_response where id = (prev->>'v3')::bigint and status_code = 200;
    exception when others then radar := null; v2 := null; v3 := null;
    end;
    if jsonb_typeof(radar->'workflow_runs') is distinct from 'array' then radar := null; end if;
    if jsonb_typeof(v2->'workflow_runs') is distinct from 'array' then v2 := null; end if;
    if jsonb_typeof(v3->'workflow_runs') is distinct from 'array' then v3 := null; end if;
  end if;

  if radar is not null and v2 is not null and v3 is not null then
    select max((e->>'updated_at')::timestamptz) into v2_done from jsonb_array_elements(v2->'workflow_runs') e
      where e->>'head_branch' = 'main' and left(e->>'created_at', 10) = today and e->>'status' = 'completed' and e->>'conclusion' = 'success';
    select count(*) into busy from (
      select e from jsonb_array_elements(radar->'workflow_runs') e
      union all select e from jsonb_array_elements(v2->'workflow_runs') e
      union all select e from jsonb_array_elements(v3->'workflow_runs') e) x
      where x.e->>'status' <> 'completed';
    select max((e->>'updated_at')::timestamptz) into hunter_last from jsonb_array_elements(v3->'workflow_runs') e where e->>'status' = 'completed';

    -- 2. The hunter's own report of the day. Missing, old or unreadable is "not reported complete".
    begin
      select value::jsonb into st from public.kv where key = 'ops:hunter:status';
      reported_complete := st is not null and st->>'day' in (today, today_il) and (st->>'sheet')::boolean is true
        and coalesce((st->>'worldDue')::int, 1) = 0 and coalesce((st->>'birthsDue')::int, 1) = 0;
    exception when others then reported_complete := false;
    end;

    -- 3. One recovery pass, when every condition holds.
    select count(*), max(at) into starts, last_start from ops_hunter_recover where kind = 'start' and detail->>'day' = today;
    if v2_done is not null and now() - v2_done > interval '60 minutes' and busy = 0
       and (hunter_last is null or now() - hunter_last > interval '15 minutes')
       and not reported_complete
       and starts < 2 and (last_start is null or last_start < now() - interval '2 hours') then
      why := case when st is null or st->>'day' is null or st->>'day' not in (today, today_il) then 'no_report_today' else 'reported_incomplete' end;
      req := net.http_post(url := base || '/workflows/radar-v3.yml/dispatches',
                           body := jsonb_build_object('ref', 'main', 'inputs', jsonb_build_object('pass', 'recovery')),
                           headers := hdr, timeout_milliseconds := 20000);
      insert into ops_hunter_recover (kind, detail) values ('start', jsonb_build_object('day', today, 'n', starts + 1, 'why', why, 'after', v2_done, 'req', req));
      act := 'start';
    end if;
  end if;

  -- 4. Ask again.
  insert into ops_hunter_recover (kind, detail) values ('ask', jsonb_build_object(
    'day', today,
    'radar', net.http_get(url := base || '/workflows/trend-radar.yml/runs?per_page=20&created=%3E%3D' || today, headers := hdr, timeout_milliseconds := 20000),
    'v2', net.http_get(url := base || '/workflows/radar-v2.yml/runs?per_page=20&created=%3E%3D' || today, headers := hdr, timeout_milliseconds := 20000),
    'v3', net.http_get(url := base || '/workflows/radar-v3.yml/runs?per_page=50&created=%3E%3D' || today, headers := hdr, timeout_milliseconds := 20000),
    'read', jsonb_build_object('v2_done', v2_done, 'busy', busy, 'hunter_last', hunter_last, 'reported_complete', reported_complete)));
  delete from ops_hunter_recover where kind = 'ask' and at < now() - interval '2 days';
  delete from ops_hunter_recover where at < now() - interval '60 days';
  return act;
end;
$$;
revoke all on function public.ops_hunter_recover() from public, anon, authenticated;

select cron.unschedule(jobid) from cron.job where jobname = 'ops-hunter-recover';
select cron.schedule('ops-hunter-recover', '10,40 9-19 * * *', 'select public.ops_hunter_recover()');
