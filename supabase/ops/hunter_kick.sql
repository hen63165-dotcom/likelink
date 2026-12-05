-- 🏹 The hunter's daily start (operations, outside every radar; applied through the MCP, never in supabase/migrations/).
--
-- Why: the hunter (Radar V3, look only) starts by itself only from main (radar-v3.yml: workflow_run after "Radar V2
-- (shadow)"), and its merge waits for the owner's word. Until then it ran only when a commit was pushed to its
-- branch, so a day without a push was a day its cohort book and its picks were never written (the owner, 5.12:
-- "nothing stays hanging in the air, unconnected").
--
-- What it does, every 15 minutes from 06:00 to 22:45 UTC, only with the owner's GitHub token already in Vault for the
-- morning kick ('gh_actions_dispatch'):
--   1. Reads the answers it asked for on the previous tick (≤ 30 minutes old, today only): today's main runs of
--      "Radar V2 (shadow)", today's runs of the hunter on any branch, and whether the hunter has ever run from main.
--   2. Once the hunter has run from main, it stands down for good: main's own trigger runs it after V2.
--   3. Else, when V2 succeeded today, nothing of V2 still runs, 10 minutes have passed since it ended, and no hunter
--      run started after it runs or succeeded → starts radar-v3.yml on its working branch (twice a day at most, two
--      hours apart; the second only when the first did not succeed).
--   4. Asks GitHub again.
-- It never starts, stops or cancels "Trend radar" or Radar V2, never changes a file, an input or a rule, and the
-- hunter it starts is the same look-only run a push starts (radar-v3/mode.json): it reads the radar's state read only.
-- The log is the server-only table ops_hunter_kick (no policy: anon and authenticated read nothing).

create table if not exists public.ops_hunter_kick (
  id bigserial primary key,
  at timestamptz not null default now(),
  kind text not null check (kind in ('ask', 'start', 'stand_down', 'no_token')),
  detail jsonb not null default '{}'::jsonb
);
alter table public.ops_hunter_kick enable row level security;
revoke all on table public.ops_hunter_kick from public, anon, authenticated;
revoke all on sequence public.ops_hunter_kick_id_seq from public, anon, authenticated;
create index if not exists ops_hunter_kick_kind_at on public.ops_hunter_kick (kind, at desc);

create or replace function public.ops_hunter_kick() returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  base constant text := 'https://api.github.com/repos/hen63165-dotcom/likelink/actions';
  branch constant text := 'claude/likelink2-design-execution-f0ga6q';
  tok text;
  today text := to_char(now() at time zone 'utc', 'YYYY-MM-DD');
  hdr jsonb;
  prev jsonb;
  v2 jsonb;
  v3 jsonb;
  onmain jsonb;
  done_at timestamptz;
  v2_busy int;
  v3_ok int;
  starts int;
  last_start timestamptz;
  req bigint;
  act text := 'ok';
begin
  if exists (select 1 from ops_hunter_kick where kind = 'stand_down') then return 'stood_down'; end if;
  select decrypted_secret into tok from vault.decrypted_secrets where name = 'gh_actions_dispatch' order by created_at desc limit 1;
  if tok is null or length(tok) < 20 then
    if not exists (select 1 from ops_hunter_kick where kind = 'no_token' and at > now() - interval '1 day') then
      insert into ops_hunter_kick (kind) values ('no_token');
    end if;
    return 'no_token';
  end if;
  hdr := jsonb_build_object('Authorization', 'Bearer ' || tok, 'Accept', 'application/vnd.github+json',
                            'X-GitHub-Api-Version', '2022-11-28', 'User-Agent', 'likelink-hunter-kick',
                            'Content-Type', 'application/json');

  -- 1. The previous tick's answers, for today only.
  select detail into prev from ops_hunter_kick
    where kind = 'ask' and at > now() - interval '30 minutes' and detail->>'day' = today order by at desc limit 1;
  if prev is not null then
    begin
      select content::jsonb into v2 from net._http_response where id = (prev->>'v2')::bigint and status_code = 200;
      select content::jsonb into v3 from net._http_response where id = (prev->>'v3')::bigint and status_code = 200;
      select content::jsonb into onmain from net._http_response where id = (prev->>'main')::bigint and status_code = 200;
    exception when others then v2 := null; v3 := null; onmain := null;
    end;
    if coalesce(jsonb_typeof(v2->'workflow_runs'), '') <> 'array' then v2 := null; end if;
    if coalesce(jsonb_typeof(v3->'workflow_runs'), '') <> 'array' then v3 := null; end if;
    if coalesce(jsonb_typeof(onmain->'total_count'), '') <> 'number' then onmain := null; end if;
  end if;

  -- 2. The hunter runs from main: main's own trigger takes over, this stands down for good.
  if onmain is not null and (onmain->>'total_count')::int > 0 then
    insert into ops_hunter_kick (kind, detail) values ('stand_down', jsonb_build_object('day', today, 'main_runs', (onmain->>'total_count')::int));
    return 'stood_down';
  end if;

  -- 3. After V2's successful run of the day, once, unless a hunter run after it runs or succeeded.
  if v2 is not null and v3 is not null and onmain is not null then
    select max((e->>'updated_at')::timestamptz) into done_at from jsonb_array_elements(v2->'workflow_runs') e
      where left(e->>'created_at', 10) = today and e->>'status' = 'completed' and e->>'conclusion' = 'success';
    select count(*) into v2_busy from jsonb_array_elements(v2->'workflow_runs') e where e->>'status' <> 'completed';
    select count(*) into v3_ok from jsonb_array_elements(v3->'workflow_runs') e
      where done_at is not null and (e->>'created_at')::timestamptz >= done_at - interval '2 minutes'
        and (e->>'status' <> 'completed' or e->>'conclusion' = 'success');
    select count(*), max(at) into starts, last_start from ops_hunter_kick where kind = 'start' and detail->>'day' = today;
    if done_at is not null and now() - done_at > interval '10 minutes' and v2_busy = 0 and v3_ok = 0
       and starts < 2 and (last_start is null or last_start < now() - interval '2 hours') then
      req := net.http_post(url := base || '/workflows/radar-v3.yml/dispatches', body := jsonb_build_object('ref', branch),
                           headers := hdr, timeout_milliseconds := 20000);
      insert into ops_hunter_kick (kind, detail) values ('start', jsonb_build_object('day', today, 'n', starts + 1, 'after', done_at, 'req', req));
      act := 'start';
    end if;
  end if;

  -- 4. Ask again.
  insert into ops_hunter_kick (kind, detail) values ('ask', jsonb_build_object(
    'day', today,
    'v2', net.http_get(url := base || '/workflows/radar-v2.yml/runs?branch=main&per_page=20&created=%3E%3D' || today,
                       headers := hdr, timeout_milliseconds := 20000),
    'v3', net.http_get(url := base || '/workflows/radar-v3.yml/runs?per_page=50&created=%3E%3D' || today,
                       headers := hdr, timeout_milliseconds := 20000),
    'main', net.http_get(url := base || '/workflows/radar-v3.yml/runs?branch=main&per_page=1',
                         headers := hdr, timeout_milliseconds := 20000),
    'read', jsonb_build_object('done', done_at, 'v2_busy', v2_busy, 'v3_after', v3_ok)));
  delete from ops_hunter_kick where kind = 'ask' and at < now() - interval '2 days';
  delete from ops_hunter_kick where at < now() - interval '60 days';
  return act;
end;
$$;

revoke all on function public.ops_hunter_kick() from public, anon, authenticated;

select cron.unschedule(jobid) from cron.job where jobname = 'ops-hunter-kick';
select cron.schedule('ops-hunter-kick', '*/15 6-22 * * *', 'select public.ops_hunter_kick()');
