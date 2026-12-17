-- 🔒 The store lease's second keeper (operations, outside every radar; applied through the MCP, never in
-- supabase/migrations/). 16.12, the owner: "close the gap when every attempt to take the lease fails".
--
-- Why: the hunter and the trend shelf take the store lease (kv 'ops:store-lease', api/_utils/keysHandler.mjs
-- op=store-lease) from their own runner. When that runner cannot reach the API (three tries failed), the free-key
-- doors would read the store while they run. This keeper does not depend on the runner: every 5 minutes it asks
-- GitHub (the owner's token already in Vault, 'gh_actions_dispatch', the same one the kicks use) whether a run of
-- radar-v3.yml or trend-shelf.yml is in progress on main, and while one is, it holds that holder's lease for the
-- next 15 minutes (renewed every tick, so it ends at most 15 minutes after the run). It only ever extends a lease:
-- it never shortens or clears one, never starts, stops or cancels a run, and changes nothing of either radar.
-- Two phases like the kicks: a tick reads the answers it asked for on the previous tick (≤ 12 minutes old), acts,
-- then asks again. The log is the server-only table ops_lease_watch (no policy: anon and authenticated read nothing).

create table if not exists public.ops_lease_watch (
  id bigserial primary key,
  at timestamptz not null default now(),
  kind text not null check (kind in ('ask', 'hold', 'no_token')),
  detail jsonb not null default '{}'::jsonb
);
alter table public.ops_lease_watch enable row level security;
revoke all on table public.ops_lease_watch from public, anon, authenticated;
revoke all on sequence public.ops_lease_watch_id_seq from public, anon, authenticated;
create index if not exists ops_lease_watch_kind_at on public.ops_lease_watch (kind, at desc);

create or replace function public.ops_lease_watch() returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  base constant text := 'https://api.github.com/repos/hen63165-dotcom/likelink/actions/workflows';
  tok text;
  hdr jsonb;
  prev jsonb;
  ans jsonb;
  holder text;
  running text[] := '{}';
  until_txt text := to_char((now() + interval '15 minutes') at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
  rh bigint;
  rs bigint;
begin
  select decrypted_secret into tok from vault.decrypted_secrets where name = 'gh_actions_dispatch' order by created_at desc limit 1;
  if tok is null or length(tok) < 20 then
    if not exists (select 1 from ops_lease_watch where kind = 'no_token' and at > now() - interval '1 day') then
      insert into ops_lease_watch (kind) values ('no_token');
    end if;
    return 'no_token';
  end if;
  hdr := jsonb_build_object('Authorization', 'Bearer ' || tok, 'Accept', 'application/vnd.github+json',
                            'X-GitHub-Api-Version', '2022-11-28', 'User-Agent', 'likelink-lease-watch');

  -- 1. The previous tick's answers.
  select detail into prev from ops_lease_watch where kind = 'ask' and at > now() - interval '12 minutes' order by at desc limit 1;
  if prev is not null then
    foreach holder in array array['hunter', 'shelf'] loop
      select content::jsonb into ans from net._http_response where id = (prev->>holder)::bigint and status_code = 200;
      if ans is not null and coalesce((ans->>'total_count')::int, 0) > 0 then running := running || holder; end if;
    end loop;
  end if;

  -- 2. Hold the lease for every run in progress (extend only). One statement per holder, computed from the row as it
  -- is at that instant (17.12): the row lock serialises it with any other write, and the keys doors' compare-and-swap
  -- sees the new updated_at and retries, so nothing written meanwhile is lost.
  foreach holder in array running loop
    insert into kv (key, value) values ('ops:store-lease', jsonb_build_object('holders', jsonb_build_object(holder, until_txt))::text)
    on conflict (key) do update set value = (
      with cur as (select case when jsonb_typeof(kv.value::jsonb) = 'object' then kv.value::jsonb else '{}'::jsonb end as j)
      select case
        when (cur.j->'holders'->>holder) is not null and (cur.j->'holders'->>holder)::timestamptz >= until_txt::timestamptz then kv.value
        else jsonb_set(case when jsonb_typeof(cur.j->'holders') = 'object' then cur.j else jsonb_set(cur.j, '{holders}', '{}'::jsonb) end,
                       array['holders', holder], to_jsonb(until_txt))::text
      end from cur);
  end loop;
  if array_length(running, 1) > 0 then
    insert into ops_lease_watch (kind, detail) values ('hold', jsonb_build_object('running', to_jsonb(running), 'until', until_txt));
  end if;

  -- 3. Ask again: runs in progress on main.
  rh := net.http_get(url := base || '/radar-v3.yml/runs?status=in_progress&branch=main&per_page=1', headers := hdr);
  rs := net.http_get(url := base || '/trend-shelf.yml/runs?status=in_progress&branch=main&per_page=1', headers := hdr);
  insert into ops_lease_watch (kind, detail) values ('ask', jsonb_build_object('hunter', rh, 'shelf', rs));
  delete from ops_lease_watch where kind = 'ask' and at < now() - interval '2 days';
  return case when array_length(running, 1) > 0 then 'hold:' || array_to_string(running, ',') else 'ok' end;
end;
$$;
revoke all on function public.ops_lease_watch() from public, anon, authenticated;

-- Every 5 minutes, all day (a run can start on GitHub's own late schedule).
select cron.unschedule('ops-lease-watch') where exists (select 1 from cron.job where jobname = 'ops-lease-watch');
select cron.schedule('ops-lease-watch', '*/5 * * * *', $c$select public.ops_lease_watch()$c$);
