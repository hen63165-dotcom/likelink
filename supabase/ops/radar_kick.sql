-- 🕰️ The morning kick (operations, outside the frozen radar; applied through the MCP, never in supabase/migrations/).
--
-- Why: GitHub's scheduler on this repository starts the morning reading late or never. Measured 24.11–3.12: the
-- "37 5 * * *" run of Trend radar started 14:28–17:22 UTC on most days, 1.12's slot fired 18.6 hours late (2.12
-- 00:15) and 2.12's never fired; the hourly sentinel and guardian fired about once a day. pg_cron here ran every
-- one of its 48 hourly jobs on the second. A UTC day with no reading is a missing morning of the blind test, and the
-- page's openings and countdown are timed for 05:37 UTC.
--
-- What it does, every 5 minutes from 05:00 to 23:55 UTC, only with the owner's fine-grained GitHub token in Vault
-- ('gh_actions_dispatch': this repository only, Actions read and write). Without it nothing is asked ('no_token').
--   1. Reads the answers it asked for on the previous tick (≤ 12 minutes old, today's main runs of "Trend radar" and
--      of "Radar V2 (shadow)"); a missing or unreadable answer means it does nothing this tick.
--   2. No reading today that runs or succeeded, between 05:50 and 23:30 → starts trend-radar.yml on main (at most
--      2 starts a day, 40 minutes apart). The run is the frozen workflow, unchanged, with no inputs.
--   3. An earlier reading of the day runs or succeeded, and a later one is still waiting or running → the later one is
--      cancelled when it is GitHub's own late scheduled run or one this kick started. A hand-started run is never
--      touched. A run is caught within minutes of its start, long before it writes anything (it writes at its end).
--   4. A reading succeeded today and no V2 run started after it within 20 minutes → starts radar-v2.yml on main
--      (once a day). V2 seals only the board's own day and keeps the first seal of a day.
--   5. Asks GitHub for the two lists again.
-- It changes no code, rule, date or input of the radar: it makes the frozen morning run start on time, once a day.
-- The log is the server-only table ops_radar_kick (no policy: anon and authenticated read nothing).

create table if not exists public.ops_radar_kick (
  id bigserial primary key,
  at timestamptz not null default now(),
  kind text not null check (kind in ('ask', 'start_v1', 'start_v2', 'cancel', 'no_token')),
  detail jsonb not null default '{}'::jsonb
);
alter table public.ops_radar_kick enable row level security;
revoke all on table public.ops_radar_kick from public, anon, authenticated;
revoke all on sequence public.ops_radar_kick_id_seq from public, anon, authenticated;
create index if not exists ops_radar_kick_kind_at on public.ops_radar_kick (kind, at desc);

create or replace function public.ops_radar_kick() returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  base constant text := 'https://api.github.com/repos/hen63165-dotcom/likelink/actions';
  tok text;
  today text := to_char(now() at time zone 'utc', 'YYYY-MM-DD');
  mins int := extract(hour from now() at time zone 'utc')::int * 60 + extract(minute from now() at time zone 'utc')::int;
  hdr jsonb;
  prev jsonb;
  v1 jsonb;
  v2 jsonb;
  s1 int;
  s2 int;
  alive int := null;
  first_id text;
  first_at timestamptz;
  done_at timestamptz;
  starts int;
  last_start timestamptz;
  r jsonb;
  req bigint;
  acts text[] := '{}';
begin
  select decrypted_secret into tok from vault.decrypted_secrets where name = 'gh_actions_dispatch' order by created_at desc limit 1;
  if tok is null or length(tok) < 20 then
    if not exists (select 1 from ops_radar_kick where kind = 'no_token' and at > now() - interval '1 day') then
      insert into ops_radar_kick (kind) values ('no_token');
    end if;
    return 'no_token';
  end if;
  hdr := jsonb_build_object('Authorization', 'Bearer ' || tok, 'Accept', 'application/vnd.github+json',
                            'X-GitHub-Api-Version', '2022-11-28', 'User-Agent', 'likelink-radar-kick',
                            'Content-Type', 'application/json');

  -- 1. The previous tick's answers, for today only.
  select detail into prev from ops_radar_kick
    where kind = 'ask' and at > now() - interval '12 minutes' and detail->>'day' = today order by at desc limit 1;
  if prev is not null then
    select status_code into s1 from net._http_response where id = (prev->>'v1')::bigint;
    select status_code into s2 from net._http_response where id = (prev->>'v2')::bigint;
    begin
      select content::jsonb into v1 from net._http_response where id = (prev->>'v1')::bigint and status_code = 200;
    exception when others then v1 := null;
    end;
    begin
      select content::jsonb into v2 from net._http_response where id = (prev->>'v2')::bigint and status_code = 200;
    exception when others then v2 := null;
    end;
    if coalesce(jsonb_typeof(v1->'workflow_runs'), '') <> 'array' then v1 := null; end if;
    if coalesce(jsonb_typeof(v2->'workflow_runs'), '') <> 'array' then v2 := null; end if;
  end if;

  if v1 is not null then
    -- Today's readings on main that run or succeeded, and the earliest of them.
    select count(*) into alive from jsonb_array_elements(v1->'workflow_runs') e
      where left(e->>'created_at', 10) = today and (e->>'status' <> 'completed' or e->>'conclusion' = 'success');
    select e->>'id', (e->>'created_at')::timestamptz into first_id, first_at from jsonb_array_elements(v1->'workflow_runs') e
      where left(e->>'created_at', 10) = today and (e->>'status' <> 'completed' or e->>'conclusion' = 'success')
      order by (e->>'created_at')::timestamptz, (e->>'id')::bigint limit 1;

    -- 2. No reading today: start it (twice a day at most, 40 minutes apart).
    select count(*), max(at) into starts, last_start from ops_radar_kick where kind = 'start_v1' and detail->>'day' = today;
    if alive = 0 and mins between 350 and 1410 and starts < 2 and (last_start is null or last_start < now() - interval '40 minutes') then
      req := net.http_post(url := base || '/workflows/trend-radar.yml/dispatches', body := '{"ref":"main"}'::jsonb,
                           headers := hdr, timeout_milliseconds := 20000);
      insert into ops_radar_kick (kind, detail) values ('start_v1', jsonb_build_object('day', today, 'n', starts + 1, 'req', req));
      acts := array_append(acts, 'start_v1');
    end if;

    -- 3. A later duplicate while an earlier reading of the day runs or succeeded: GitHub's late scheduled run, or a
    --    start of this kick still waiting. A hand-started run is never cancelled.
    if first_id is not null then
      for r in
        select e from jsonb_array_elements(v1->'workflow_runs') e
        where left(e->>'created_at', 10) = today
          and e->>'id' <> first_id
          and e->>'status' in ('queued', 'in_progress', 'waiting', 'pending', 'requested')
          and (e->>'created_at')::timestamptz >= first_at
          and (e->>'event' = 'schedule'
               or (e->>'event' = 'workflow_dispatch' and exists (
                     select 1 from ops_radar_kick k where k.kind = 'start_v1' and k.detail->>'day' = today
                       and (e->>'created_at')::timestamptz between k.at - interval '1 minute' and k.at + interval '3 minutes')))
          and not exists (select 1 from ops_radar_kick k where k.kind = 'cancel' and k.detail->>'run' = e->>'id')
      loop
        req := net.http_post(url := base || '/runs/' || (r->>'id') || '/cancel', body := '{}'::jsonb,
                             headers := hdr, timeout_milliseconds := 20000);
        insert into ops_radar_kick (kind, detail) values ('cancel', jsonb_build_object('day', today, 'run', r->>'id',
          'event', r->>'event', 'created', r->>'created_at', 'kept', first_id, 'req', req));
        acts := array_append(acts, 'cancel');
      end loop;
    end if;

    -- 4. V2 after the newest successful reading of the day (once a day, 20 minutes after it ended).
    select max((e->>'updated_at')::timestamptz) into done_at from jsonb_array_elements(v1->'workflow_runs') e
      where left(e->>'created_at', 10) = today and e->>'status' = 'completed' and e->>'conclusion' = 'success';
    if done_at is not null and now() - done_at > interval '20 minutes' and v2 is not null
       and not exists (select 1 from jsonb_array_elements(v2->'workflow_runs') e where (e->>'created_at')::timestamptz >= done_at - interval '2 minutes')
       and not exists (select 1 from ops_radar_kick where kind = 'start_v2' and detail->>'day' = today) then
      req := net.http_post(url := base || '/workflows/radar-v2.yml/dispatches', body := '{"ref":"main"}'::jsonb,
                           headers := hdr, timeout_milliseconds := 20000);
      insert into ops_radar_kick (kind, detail) values ('start_v2', jsonb_build_object('day', today, 'after', done_at, 'req', req));
      acts := array_append(acts, 'start_v2');
    end if;
  end if;

  -- 5. Ask again (counts of what was read are kept with the ask; never a run's content).
  insert into ops_radar_kick (kind, detail) values ('ask', jsonb_build_object(
    'day', today,
    'v1', net.http_get(url := base || '/workflows/trend-radar.yml/runs?branch=main&per_page=50&created=%3E%3D' || today,
                       headers := hdr, timeout_milliseconds := 20000),
    'v2', net.http_get(url := base || '/workflows/radar-v2.yml/runs?branch=main&per_page=20&created=%3E%3D' || today,
                       headers := hdr, timeout_milliseconds := 20000),
    'read', jsonb_build_object('v1', s1, 'v2', s2, 'alive', alive, 'first', first_id),
    'acts', to_jsonb(acts)));
  delete from ops_radar_kick where kind = 'ask' and at < now() - interval '2 days';
  delete from ops_radar_kick where at < now() - interval '60 days';
  return coalesce(nullif(array_to_string(acts, ','), ''), 'ok');
end;
$$;

revoke all on function public.ops_radar_kick() from public, anon, authenticated;

select cron.unschedule('ops-radar-kick') where exists (select 1 from cron.job where jobname = 'ops-radar-kick');
select cron.schedule('ops-radar-kick', '*/5 5-23 * * *', 'select public.ops_radar_kick()');
