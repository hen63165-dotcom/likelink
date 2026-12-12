-- 🛍️ The trend shelf's morning start (operations, outside every radar; applied through the MCP, never in
-- supabase/migrations/).
--
-- Why: the shelf (trend-shelf.yml, 06:13 UTC) is started by GitHub's scheduler hours late: 22:35 on 10.12, 23:24 on
-- 11.12, 22:06 on 12.12. A dupe the shelf finds then reaches the channel only at night or the next day (the owner,
-- 12.12: "do it, verify, check, merge and connect").
--
-- What it does, every 15 minutes from 06:00 to 12:45 UTC, with the owner's GitHub token already in Vault for the
-- morning kick ('gh_actions_dispatch'):
--   1. Reads the answers it asked for on the previous tick (≤ 30 minutes old, today only): today's main runs of
--      "Trend radar", "Radar V2 (shadow)", the hunter and the shelf.
--   2. Starts trend-shelf.yml on main only when: the radar's reading of the day succeeded; nothing of the radar,
--      Radar V2 or the hunter is running; the hunter's run of the day succeeded and ended 10 minutes ago (from 09:00
--      UTC the radar's and V2's own success is enough, so a failed hunter never holds the shelf); and no shelf run of
--      the day on main runs or succeeded. Twice a day at most, two hours apart. Never on Saturday (Israel).
--   3. Asks GitHub again.
-- The shelf, the radar, Radar V2 and the hunter all ask the store through the same affiliate account: the shelf starts
-- only after the three have ended, so it never asks beside them. It never starts, stops or cancels a radar, never
-- changes a file, an input or a rule; the shelf it starts is the same run GitHub's schedule starts (which stays).
-- The log is the server-only table ops_shelf_kick (no policy: anon and authenticated read nothing).

create table if not exists public.ops_shelf_kick (
  id bigserial primary key,
  at timestamptz not null default now(),
  kind text not null check (kind in ('ask', 'start', 'no_token')),
  detail jsonb not null default '{}'::jsonb
);
alter table public.ops_shelf_kick enable row level security;
revoke all on table public.ops_shelf_kick from public, anon, authenticated;
revoke all on sequence public.ops_shelf_kick_id_seq from public, anon, authenticated;
create index if not exists ops_shelf_kick_kind_at on public.ops_shelf_kick (kind, at desc);

create or replace function public.ops_shelf_kick() returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  base constant text := 'https://api.github.com/repos/hen63165-dotcom/likelink/actions';
  tok text;
  today text := to_char(now() at time zone 'utc', 'YYYY-MM-DD');
  hdr jsonb;
  prev jsonb;
  v1 jsonb;
  v2 jsonb;
  v3 jsonb;
  shelf jsonb;
  v1_ok int;
  v2_ok int;
  busy int;
  done_at timestamptz;
  shelf_ok int;
  starts int;
  last_start timestamptz;
  req bigint;
  act text := 'ok';
begin
  if extract(isodow from now() at time zone 'Asia/Jerusalem') = 6 then return 'saturday'; end if;
  select decrypted_secret into tok from vault.decrypted_secrets where name = 'gh_actions_dispatch' order by created_at desc limit 1;
  if tok is null or length(tok) < 20 then
    if not exists (select 1 from ops_shelf_kick where kind = 'no_token' and at > now() - interval '1 day') then
      insert into ops_shelf_kick (kind) values ('no_token');
    end if;
    return 'no_token';
  end if;
  hdr := jsonb_build_object('Authorization', 'Bearer ' || tok, 'Accept', 'application/vnd.github+json',
                            'X-GitHub-Api-Version', '2022-11-28', 'User-Agent', 'likelink-shelf-kick',
                            'Content-Type', 'application/json');

  -- 1. The previous tick's answers, for today only.
  select detail into prev from ops_shelf_kick
    where kind = 'ask' and at > now() - interval '30 minutes' and detail->>'day' = today order by at desc limit 1;
  if prev is not null then
    begin
      select content::jsonb into v1 from net._http_response where id = (prev->>'v1')::bigint and status_code = 200;
      select content::jsonb into v2 from net._http_response where id = (prev->>'v2')::bigint and status_code = 200;
      select content::jsonb into v3 from net._http_response where id = (prev->>'v3')::bigint and status_code = 200;
      select content::jsonb into shelf from net._http_response where id = (prev->>'shelf')::bigint and status_code = 200;
    exception when others then v1 := null; v2 := null; v3 := null; shelf := null;
    end;
    if coalesce(jsonb_typeof(v1->'workflow_runs'), '') <> 'array' then v1 := null; end if;
    if coalesce(jsonb_typeof(v2->'workflow_runs'), '') <> 'array' then v2 := null; end if;
    if coalesce(jsonb_typeof(v3->'workflow_runs'), '') <> 'array' then v3 := null; end if;
    if coalesce(jsonb_typeof(shelf->'workflow_runs'), '') <> 'array' then shelf := null; end if;
  end if;

  -- 2. After the radar, Radar V2 and the hunter ended, once, unless a shelf run of the day runs or succeeded.
  if v1 is not null and v2 is not null and v3 is not null and shelf is not null then
    select count(*) into v1_ok from jsonb_array_elements(v1->'workflow_runs') e
      where e->>'status' = 'completed' and e->>'conclusion' = 'success';
    select count(*) into v2_ok from jsonb_array_elements(v2->'workflow_runs') e
      where e->>'status' = 'completed' and e->>'conclusion' = 'success';
    select count(*) into busy from jsonb_array_elements(
      (v1->'workflow_runs') || (v2->'workflow_runs') || (v3->'workflow_runs')) e where e->>'status' <> 'completed';
    select min((e->>'updated_at')::timestamptz) into done_at from jsonb_array_elements(v3->'workflow_runs') e
      where e->>'status' = 'completed' and e->>'conclusion' = 'success';
    select count(*) into shelf_ok from jsonb_array_elements(shelf->'workflow_runs') e
      where e->>'status' <> 'completed' or e->>'conclusion' = 'success';
    select count(*), max(at) into starts, last_start from ops_shelf_kick where kind = 'start' and detail->>'day' = today;
    if v1_ok > 0 and v2_ok > 0 and busy = 0 and shelf_ok = 0
       and ((done_at is not null and now() - done_at > interval '10 minutes')
            or extract(hour from now() at time zone 'utc') >= 9)
       and starts < 2 and (last_start is null or last_start < now() - interval '2 hours') then
      req := net.http_post(url := base || '/workflows/trend-shelf.yml/dispatches', body := jsonb_build_object('ref', 'main'),
                           headers := hdr, timeout_milliseconds := 20000);
      insert into ops_shelf_kick (kind, detail) values ('start', jsonb_build_object('day', today, 'n', starts + 1, 'after', done_at, 'req', req));
      act := 'start';
    end if;
  end if;

  -- 3. Ask again.
  insert into ops_shelf_kick (kind, detail) values ('ask', jsonb_build_object(
    'day', today,
    'v1', net.http_get(url := base || '/workflows/trend-radar.yml/runs?branch=main&per_page=20&created=%3E%3D' || today,
                       headers := hdr, timeout_milliseconds := 20000),
    'v2', net.http_get(url := base || '/workflows/radar-v2.yml/runs?branch=main&per_page=20&created=%3E%3D' || today,
                       headers := hdr, timeout_milliseconds := 20000),
    'v3', net.http_get(url := base || '/workflows/radar-v3.yml/runs?branch=main&per_page=20&created=%3E%3D' || today,
                       headers := hdr, timeout_milliseconds := 20000),
    'shelf', net.http_get(url := base || '/workflows/trend-shelf.yml/runs?branch=main&per_page=20&created=%3E%3D' || today,
                          headers := hdr, timeout_milliseconds := 20000),
    'read', jsonb_build_object('radar_ok', v1_ok, 'v2_ok', v2_ok, 'busy', busy, 'hunter_done', done_at, 'shelf_today', shelf_ok)));
  delete from ops_shelf_kick where kind = 'ask' and at < now() - interval '2 days';
  delete from ops_shelf_kick where at < now() - interval '60 days';
  return act;
end;
$$;

revoke all on function public.ops_shelf_kick() from public, anon, authenticated;

select cron.unschedule(jobid) from cron.job where jobname = 'ops-shelf-kick';
select cron.schedule('ops-shelf-kick', '*/15 6-12 * * *', 'select public.ops_shelf_kick()');
