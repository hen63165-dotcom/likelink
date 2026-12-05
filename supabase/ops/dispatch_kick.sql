-- ⏱️ The site's hourly beat, on time (operations, outside every radar; applied through the MCP, never in supabase/migrations/).
--
-- Why: the site's own jobs (the radar guardian, the channel engine, the store's earnings, the marketing engine, …) run
-- when "LikeLink2 cloud dispatcher" (.github/workflows/cloud-dispatcher.yml, scheduled every hour at :07) calls the
-- light cron. GitHub's scheduler fired it 1–3 times a day: on 5.12 the last beat was 07:31 UTC and at 16:58 the
-- scheduler read `overdue` (33,887 s since the last fire); 1.12–5.12 it ran 8 times in 5 days. Every job was late.
--
-- What it does, every 15 minutes, only with the owner's GitHub token already in Vault for the morning kick
-- ('gh_actions_dispatch'):
--   1. Reads the answer it asked for on the previous tick (≤ 30 minutes old): the dispatcher's newest run on main.
--   2. When that run started more than 55 minutes ago (or there is none) and this did not start one in the last 55
--      minutes → starts cloud-dispatcher.yml on main (the same run GitHub's schedule starts; it calls the light cron,
--      which runs only the jobs that are due and keeps its own quiet hours).
--   3. Asks GitHub again.
-- It starts nothing else: never a radar, never a cancel, never a file, input or rule. The log is the server-only table
-- ops_dispatch_kick (no policy: anon and authenticated read nothing).

create table if not exists public.ops_dispatch_kick (
  id bigserial primary key,
  at timestamptz not null default now(),
  kind text not null check (kind in ('ask', 'start', 'no_token')),
  detail jsonb not null default '{}'::jsonb
);
alter table public.ops_dispatch_kick enable row level security;
revoke all on table public.ops_dispatch_kick from public, anon, authenticated;
revoke all on sequence public.ops_dispatch_kick_id_seq from public, anon, authenticated;
create index if not exists ops_dispatch_kick_kind_at on public.ops_dispatch_kick (kind, at desc);

create or replace function public.ops_dispatch_kick() returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  base constant text := 'https://api.github.com/repos/hen63165-dotcom/likelink/actions';
  tok text;
  hdr jsonb;
  prev jsonb;
  runs jsonb;
  newest timestamptz;
  last_start timestamptz;
  req bigint;
  act text := 'ok';
begin
  select decrypted_secret into tok from vault.decrypted_secrets where name = 'gh_actions_dispatch' order by created_at desc limit 1;
  if tok is null or length(tok) < 20 then
    if not exists (select 1 from ops_dispatch_kick where kind = 'no_token' and at > now() - interval '1 day') then
      insert into ops_dispatch_kick (kind) values ('no_token');
    end if;
    return 'no_token';
  end if;
  hdr := jsonb_build_object('Authorization', 'Bearer ' || tok, 'Accept', 'application/vnd.github+json',
                            'X-GitHub-Api-Version', '2022-11-28', 'User-Agent', 'likelink-dispatch-kick',
                            'Content-Type', 'application/json');

  -- 1. The previous tick's answer.
  select detail into prev from ops_dispatch_kick where kind = 'ask' and at > now() - interval '30 minutes' order by at desc limit 1;
  if prev is not null then
    begin
      select content::jsonb into runs from net._http_response where id = (prev->>'runs')::bigint and status_code = 200;
    exception when others then runs := null;
    end;
    if coalesce(jsonb_typeof(runs->'workflow_runs'), '') <> 'array' then runs := null; end if;
  end if;

  -- 2. The beat is more than 55 minutes old and this started none in that time: start one.
  if runs is not null then
    select max((e->>'created_at')::timestamptz) into newest from jsonb_array_elements(runs->'workflow_runs') e;
    select max(at) into last_start from ops_dispatch_kick where kind = 'start';
    if (newest is null or now() - newest > interval '55 minutes')
       and (last_start is null or now() - last_start > interval '55 minutes') then
      req := net.http_post(url := base || '/workflows/cloud-dispatcher.yml/dispatches', body := '{"ref":"main"}'::jsonb,
                           headers := hdr, timeout_milliseconds := 20000);
      insert into ops_dispatch_kick (kind, detail) values ('start', jsonb_build_object('newest', newest, 'req', req));
      act := 'start';
    end if;
  end if;

  -- 3. Ask again.
  insert into ops_dispatch_kick (kind, detail) values ('ask', jsonb_build_object(
    'runs', net.http_get(url := base || '/workflows/cloud-dispatcher.yml/runs?branch=main&per_page=1',
                         headers := hdr, timeout_milliseconds := 20000),
    'read', jsonb_build_object('newest', newest)));
  delete from ops_dispatch_kick where kind = 'ask' and at < now() - interval '2 days';
  delete from ops_dispatch_kick where at < now() - interval '60 days';
  return act;
end;
$$;

revoke all on function public.ops_dispatch_kick() from public, anon, authenticated;

select cron.unschedule(jobid) from cron.job where jobname = 'ops-dispatch-kick';
select cron.schedule('ops-dispatch-kick', '*/15 * * * *', 'select public.ops_dispatch_kick()');
